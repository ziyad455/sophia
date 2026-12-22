use crate::library::{media, safe, Library, Records, STORES};
use anyhow::{ensure, Context, Result};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{
    collections::{HashMap, HashSet},
    fs::File,
    io::{Read, Seek, SeekFrom, Write},
    path::Path,
    sync::atomic::{AtomicBool, Ordering},
};
use uuid::Uuid;
const CHUNK: usize = 1024 * 1024;
const LIMIT: usize = 32 * CHUNK;

#[derive(Serialize, Deserialize)]
struct Entry {
    id: String,
    size: u64,
    hashes: Vec<String>,
}
#[derive(Serialize, Deserialize)]
pub struct Manifest {
    version: u8,
    pub records: Records,
    files: Vec<Entry>,
}
pub struct Pending(pub File, pub Manifest);

pub fn pdf(file: &mut File) -> Result<()> {
    file.rewind()?;
    let mut start = Vec::new();
    (&mut *file).take(1024).read_to_end(&mut start)?;
    file.seek(SeekFrom::Start(
        file.metadata()?.len().saturating_sub(65536),
    ))?;
    let mut end = Vec::new();
    (&mut *file).take(65536).read_to_end(&mut end)?;
    ensure!(
        regex::bytes::Regex::new(r"%PDF-\d\.\d")?.is_match(&start)
            && regex::bytes::Regex::new(r"startxref\s+\d+\s+%%EOF")?.is_match(&end),
        "Choose a valid PDF file."
    );
    file.rewind()?;
    Ok(())
}

fn id(row: &Value) -> Result<&str> {
    let id = row
        .get("mediaId")
        .unwrap_or(&row["id"])
        .as_str()
        .context("Invalid file ID")?;
    ensure!(safe(id), "Invalid file ID");
    Ok(id)
}
fn transfer(
    file: &mut File,
    mut out: impl Write,
    size: u64,
    cancel: &AtomicBool,
) -> Result<Vec<String>> {
    let mut buf = vec![0; CHUNK];
    let mut hashes = Vec::new();
    let mut remaining = size;
    while remaining > 0 {
        ensure!(!cancel.load(Ordering::Relaxed), "Operation cancelled.");
        let slice = &mut buf[..remaining.min(CHUNK as u64) as usize];
        file.read_exact(slice)?;
        hashes.push(format!("{:x}", Sha256::digest(&*slice)));
        out.write_all(slice)?;
        remaining -= slice.len() as u64;
    }
    Ok(hashes)
}
pub fn export(lib: &Library, out: &mut File, cancel: &AtomicBool) -> Result<()> {
    let records = lib.snapshot(&STORES.map(String::from))?;
    let mut seen = HashSet::new();
    let mut files = Vec::new();
    for row in records["books"].iter().chain(&records["tracks"]) {
        let id = id(row)?;
        if seen.insert(id) {
            let mut file = File::open(media(&lib.root, id)?)?;
            let size = file.metadata()?.len();
            ensure!(size > 0, "Empty media file");
            files.push(Entry {
                id: id.into(),
                size,
                hashes: transfer(&mut file, std::io::sink(), size, cancel)?,
            });
        }
    }
    let manifest = Manifest {
        version: 1,
        records,
        files,
    };
    let bytes = serde_json::to_vec(&manifest)?;
    ensure!(bytes.len() <= LIMIT, "Backup manifest too large");
    out.write_all(&(bytes.len() as u32).to_le_bytes())?;
    out.write_all(&bytes)?;
    for entry in manifest.files {
        let mut file = File::open(media(&lib.root, &entry.id)?)?;
        ensure!(
            transfer(&mut file, &mut *out, entry.size, cancel)? == entry.hashes,
            "File changed during backup"
        );
    }
    Ok(())
}
pub fn inspect(mut file: File) -> Result<Pending> {
    let mut length = [0; 4];
    file.read_exact(&mut length)?;
    let size = u32::from_le_bytes(length) as usize;
    ensure!(size <= LIMIT, "Invalid backup header");
    let mut header = vec![0; size];
    file.read_exact(&mut header)?;
    let manifest: Manifest = serde_json::from_slice(&header)?;
    ensure!(
        manifest.version == 1 && manifest.records.len() == 6,
        "Unsupported backup"
    );
    let mut ids = HashSet::new();
    for kind in STORES {
        let mut seen = HashSet::new();
        for row in manifest.records.get(kind).context("Missing records")? {
            let key = row["id"].as_str().context("Missing key")?;
            ensure!(safe(key) && seen.insert(key), "Duplicate or invalid key");
            let file_id = id(row)?;
            if matches!(kind, "books" | "tracks") {
                ids.insert(file_id);
            }
        }
    }
    let mut total = 4 + size as u64;
    for entry in &manifest.files {
        ensure!(
            ids.remove(entry.id.as_str())
                && entry.size > 0
                && entry.size.div_ceil(CHUNK as u64) == entry.hashes.len() as u64,
            "Invalid backup inventory"
        );
        total = total.checked_add(entry.size).context("Invalid size")?;
    }
    ensure!(
        ids.is_empty() && total == file.metadata()?.len(),
        "Incomplete or oversized backup"
    );
    Ok(Pending(file, manifest))
}
pub fn restore(
    lib: &mut Library,
    Pending(mut file, mut manifest): Pending,
    cancel: &AtomicBool,
) -> Result<()> {
    let mut mapping = HashMap::new();
    for entry in manifest.files {
        let key = Uuid::new_v4().to_string();
        let path = media(&lib.root, &key)?;
        let mut out = File::create_new(&path)?;
        transfer(&mut file, &mut out, entry.size, cancel)?;
        out.sync_all()?;
        drop(out);
        let mut staged = File::open(path)?;
        ensure!(
            transfer(&mut staged, std::io::sink(), entry.size, cancel)? == entry.hashes,
            "Backup checksum mismatch"
        );
        if manifest.records["books"]
            .iter()
            .any(|v| id(v).ok() == Some(&entry.id))
        {
            pdf(&mut staged)?;
        }
        mapping.insert(entry.id, key);
    }
    for name in ["books", "tracks"] {
        for row in manifest.records.get_mut(name).context("Missing records")? {
            row["mediaId"] = Value::String(mapping.get(id(row)?).context("Missing file")?.clone());
        }
    }
    ensure!(!cancel.load(Ordering::Relaxed), "Operation cancelled.");
    sync_dir(&lib.root.join("media"))?;
    lib.switch(Some(manifest.records))
}
pub fn sync_dir(path: &Path) -> Result<()> {
    #[cfg(unix)]
    File::open(path)?.sync_all()?;
    #[cfg(windows)]
    let _ = path;
    Ok(())
}
