use anyhow::{ensure, Context, Result};
use rusqlite::{params, Connection};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    collections::BTreeMap,
    fs,
    path::{Path, PathBuf},
};
use uuid::Uuid;

pub const STORES: [&str; 6] = [
    "books",
    "notes",
    "highlights",
    "bookmarks",
    "settings",
    "tracks",
];
pub type Records = BTreeMap<String, Vec<Value>>;
pub struct Library {
    pub db: Connection,
    pub root: PathBuf,
}

#[derive(Deserialize)]
pub struct Change {
    kind: String,
    id: String,
    row: Option<Value>,
}

pub fn safe(id: &str) -> bool {
    (1..=80).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
}
pub fn media(root: &Path, id: &str) -> Result<PathBuf> {
    ensure!(
        Uuid::parse_str(id)?.to_string() == id,
        "Invalid media identifier"
    );
    Ok(root.join("media").join(id))
}
fn page(v: &Value) -> bool {
    v.as_u64().is_some_and(|n| n > 0)
}
fn rectangles(rects: &Value, start: u64, end: u64) -> bool {
    rects.as_array().is_some_and(|items| {
        items.iter().all(|r| {
            r["pageNumber"]
                .as_u64()
                .is_some_and(|n| (start..=end).contains(&n))
                && ["x", "y"]
                    .iter()
                    .all(|key| r[*key].as_f64().is_some_and(|n| n >= 0.0))
                && ["width", "height"]
                    .iter()
                    .all(|key| r[*key].as_f64().is_some_and(|n| n > 0.0))
        })
    })
}
fn preferences(p: &Value) -> bool {
    matches!(p["readerTheme"].as_str(), Some("system" | "light" | "dark"))
        && matches!(
            p["readingMood"].as_str(),
            Some("warm-paper" | "printed-ink" | "night-study")
        )
        && matches!(
            p["pdfFitMode"].as_str(),
            Some("fit-page" | "fit-width" | "custom")
        )
        && matches!(
            p["pdfZoom"].as_u64(),
            Some(50 | 75 | 100 | 125 | 150 | 175 | 200)
        )
        && p["readerSidebarOpen"].is_boolean()
}
fn validate(kind: &str, v: &Value) -> Result<()> {
    let id = v["id"].as_str().context("Missing identifier")?;
    ensure!(safe(id), "Invalid identifier");
    let valid = match kind {
        "books" => {
            Uuid::parse_str(id).is_ok()
                && v["bookId"] == id
                && v["userBookId"] == id
                && v["title"].is_string()
                && v["language"].is_string()
                && (v["author"].is_null() || v["author"].is_string())
                && (v["lastOpenedAt"].is_null() || v["lastOpenedAt"].is_string())
                && (v["pageCount"].is_null() || page(&v["pageCount"]))
                && v["addedAt"].is_string()
                && page(&v["currentPage"])
                && v["progressPercent"]
                    .as_f64()
                    .is_some_and(|n| (0.0..=100.).contains(&n))
        }
        "notes" => {
            v["content"].is_string()
                && v["updatedAt"].is_string()
                && v["userBookId"].is_string()
                && v["createdAt"].is_string()
                && (v["highlightId"].is_null() || v["highlightId"].is_string())
                && (v["quote"].is_null() || v["quote"].is_string())
                && (v["anchor"].is_null() || rectangles(&v["anchor"]["pdfRects"], 1, u64::MAX))
                && ["pageStart", "pageEnd"]
                    .iter()
                    .all(|k| v[*k].is_null() || page(&v[*k]))
        }
        "highlights" => {
            let start = v["pageStart"].as_u64().unwrap_or(0);
            let end = v["pageEnd"].as_u64().unwrap_or(0);
            v["text"].is_string()
                && (v["graphical"] == true
                    || v["text"].as_str().is_some_and(|t| !t.trim().is_empty()))
                && v["color"].is_string()
                && v["createdAt"].is_string()
                && v["updatedAt"].is_string()
                && (v["mode"] == "reading" || (v["mode"] == "pdf" && v["pdfRects"][0].is_object()))
                && end >= start
                && v["userBookId"].is_string()
                && v["userBookId"] == v["bookId"]
                && page(&v["pageStart"])
                && page(&v["pageEnd"])
                && rectangles(&v["pdfRects"], start, end)
        }
        "bookmarks" => {
            page(&v["page"])
                && id == format!("{}-{}", v["bookId"].as_str().unwrap_or_default(), v["page"])
        }
        "settings" => id == "music" || (id == "reader" && preferences(&v["preferences"])),
        "tracks" => true,
        _ => false,
    };
    ensure!(valid, "Invalid {kind} record");
    Ok(())
}
fn insert(db: &Connection, slot: i64, kind: &str, v: &Value) -> Result<()> {
    validate(kind, v)?;
    db.execute("INSERT INTO records VALUES(?1,?2,?3,?4) ON CONFLICT(slot,kind,id) DO UPDATE SET body=excluded.body",params![slot,kind,v["id"].as_str(),v.to_string()])?;
    Ok(())
}
fn finish(db: &Connection, slot: i64) -> Result<()> {
    let invalid:bool=db.query_row("SELECT EXISTS(SELECT 1 FROM records r WHERE slot=? AND owner IS NOT NULL AND
 (NOT EXISTS(SELECT 1 FROM records b WHERE b.slot=r.slot AND b.kind='books' AND b.id=r.owner)
 OR (kind='notes' AND body->>'highlightId' IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM records h WHERE h.slot=r.slot AND h.kind='highlights' AND h.id=r.body->>'highlightId' AND h.owner=r.owner))))",[slot],|r|r.get(0))?;
    ensure!(!invalid, "Missing book or highlight");
    db.execute("UPDATE state SET active=?, revision=revision+1", [slot])?;
    Ok(())
}
impl Library {
    pub fn open(root: PathBuf) -> Result<Self> {
        for dir in ["media", "covers"] {
            fs::create_dir_all(root.join(dir))?;
        }
        let path = root.join("library.sqlite3");
        ensure!(
            path.try_exists()? || fs::read_dir(root.join("media"))?.next().is_none(),
            "Found files without a library database. Preserve this folder before recovery."
        );
        let mut db = Connection::open(path)?;
        db.execute_batch("PRAGMA synchronous=FULL;")?;
        let tx = db.transaction()?;
        match tx.query_row("PRAGMA user_version", [], |r| r.get::<_, i64>(0))? {
            0 => {
                ensure!(
                    fs::read_dir(root.join("media"))?.next().is_none(),
                    "Cannot initialize over an existing library"
                );
                tx.execute_batch(include_str!("schema.sql"))?;
            }
            1 => (),
            _ => anyhow::bail!("Unsupported library version"),
        }
        tx.commit()?;
        ensure!(
            db.query_row("PRAGMA quick_check", [], |r| r.get::<_, String>(0))? == "ok",
            "Library integrity check failed"
        );
        let lib = Self { db, root };
        lib.cleanup()?;
        Ok(lib)
    }
    pub fn cleanup(&self) -> Result<()> {
        for dir in ["media", "covers"] {
            for entry in fs::read_dir(self.root.join(dir))? {
                let entry = entry?;
                let name = entry.file_name().to_string_lossy().into_owned();
                if Uuid::parse_str(&name).is_ok()
                    && !self.db.query_row(
                        "SELECT EXISTS(SELECT 1 FROM records WHERE media=?)",
                        [name],
                        |r| r.get::<_, bool>(0),
                    )?
                {
                    let _ = fs::remove_file(entry.path());
                }
            }
        }
        Ok(())
    }
    pub fn state(&self) -> Result<(i64, i64, Option<bool>)> {
        Ok(self
            .db
            .query_row("SELECT active,revision,redo FROM state", [], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?))
            })?)
    }
    pub fn snapshot(&self, names: &[String]) -> Result<Records> {
        let mut stmt = self.db.prepare(
            "SELECT body FROM records WHERE slot=(SELECT active FROM state) AND kind=? ORDER BY id",
        )?;
        let mut records = Records::new();
        for name in names {
            ensure!(STORES.contains(&name.as_str()), "Unknown record type");
            let mut rows = Vec::new();
            for row in stmt.query_map([name], |r| r.get::<_, String>(0))? {
                rows.push(serde_json::from_str(&row?)?);
            }
            records.insert(name.clone(), rows);
        }
        Ok(records)
    }
    pub fn read(&self, names: &[String]) -> Result<Value> {
        let (_, revision, redo) = self.state()?;
        Ok(json!({"revision":revision,"redo":redo,"records":self.snapshot(names)?}))
    }
    pub fn commit(&mut self, revision: i64, changes: Vec<Change>) -> Result<()> {
        let (slot, current, _) = self.state()?;
        ensure!(revision == current, "Library changed. Please retry.");
        let tx = self.db.transaction()?;
        let mut cleanup = false;
        for Change { kind, id, row } in changes {
            ensure!(
                STORES.contains(&kind.as_str()) && kind != "tracks" && safe(&id),
                "Invalid change"
            );
            if let Some(v) = row {
                ensure!(v["id"] == id, "Mismatched identifier");
                if kind == "books" {
                    let existing: String = tx.query_row(
                        "SELECT media FROM records WHERE slot=? AND kind='books' AND id=?",
                        params![slot, id],
                        |r| r.get(0),
                    )?;
                    ensure!(v["mediaId"] == existing, "Invalid file change");
                }
                insert(&tx, slot, &kind, &v)?;
            } else {
                cleanup |= kind == "books";
                tx.execute(
                    "DELETE FROM records WHERE slot=? AND kind=? AND id=?",
                    params![slot, kind, id],
                )?;
            }
        }
        finish(&tx, slot)?;
        tx.commit()?;
        if cleanup {
            let _ = self.cleanup();
        }
        Ok(())
    }
    pub fn add_book(&mut self, book: &Value) -> Result<()> {
        let slot = self.state()?.0;
        ensure!(
            media(
                &self.root,
                book["mediaId"].as_str().context("Missing media")?
            )?
            .is_file(),
            "Missing PDF"
        );
        let tx = self.db.transaction()?;
        ensure!(
            !tx.query_row(
                "SELECT EXISTS(SELECT 1 FROM records WHERE slot=? AND kind='books' AND id=?)",
                params![slot, book["id"].as_str()],
                |r| r.get::<_, bool>(0)
            )?,
            "Duplicate book"
        );
        insert(&tx, slot, "books", book)?;
        finish(&tx, slot)?;
        tx.commit()?;
        Ok(())
    }
    pub fn switch(&mut self, records: Option<Records>) -> Result<()> {
        let (active, _, redo) = self.state()?;
        let slot = 1 - active;
        let tx = self.db.transaction()?;
        if let Some(records) = records {
            tx.execute("DELETE FROM records WHERE slot=?", [slot])?;
            for kind in STORES {
                for row in records.get(kind).context("Incomplete backup")? {
                    insert(&tx, slot, kind, row)?;
                }
            }
            tx.execute("UPDATE state SET redo=0", [])?;
        } else {
            ensure!(redo.is_some(), "No recovery copy");
            tx.execute("UPDATE state SET redo=1-redo", [])?;
        }
        finish(&tx, slot)?;
        tx.commit()?;
        let _ = self.cleanup();
        Ok(())
    }
}
