#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod archive;
mod library;
#[cfg(test)]
mod tests;
mod updates;

use anyhow::{ensure, Context, Result};
use library::{media, Change, Library};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    fs::{self, File},
    io::{Read, Seek, SeekFrom, Write},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_window_state::StateFlags;
use uuid::Uuid;

struct Desktop {
    library: Mutex<Library>,
    root: PathBuf,
    selected: Mutex<Option<(String, PathBuf)>>,
    pending: Mutex<Option<archive::Pending>>,
    cancel: AtomicBool,
}
impl Desktop {
    fn lock(&self) -> Result<std::sync::MutexGuard<'_, Library>> {
        self.library
            .lock()
            .map_err(|_| anyhow::anyhow!("Restart Sophia to reopen your library."))
    }
    fn select(&self, path: PathBuf) -> Result<Value> {
        let info = fs::metadata(&path)?;
        ensure!(
            info.is_file()
                && path
                    .extension()
                    .is_some_and(|x| x.eq_ignore_ascii_case("pdf")),
            "Choose a PDF file."
        );
        let token = Uuid::new_v4().to_string();
        let result = json!({"name":path.file_name().context("Missing name")?.to_string_lossy(),"size":info.len(),"token":token});
        *self
            .selected
            .lock()
            .map_err(|_| anyhow::anyhow!("Selection unavailable"))? = Some((token, path));
        Ok(result)
    }
}

fn save(
    app: &AppHandle,
    extension: &str,
    write: impl FnOnce(&mut File) -> Result<()>,
) -> Result<()> {
    let path = app
        .dialog()
        .file()
        .add_filter(extension, &[extension])
        .set_file_name(format!("Sophia.{extension}"))
        .blocking_save_file()
        .context("Operation cancelled.")?
        .into_path()?;
    let parent = path
        .parent()
        .context("Invalid destination")?
        .canonicalize()?;
    ensure!(
        !parent.starts_with(app.state::<Desktop>().root.canonicalize()?)
            && path
                .extension()
                .is_some_and(|x| x.eq_ignore_ascii_case(extension)),
        "Choose a .{extension} destination outside Sophia’s data directory."
    );
    let mut tmp = tempfile::NamedTempFile::new_in(&parent)?;
    write(tmp.as_file_mut())?;
    tmp.as_file().sync_all()?;
    tmp.persist(path)?;
    archive::sync_dir(&parent)
}
#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase", deny_unknown_fields)]
enum Action {
    Read { names: Vec<String> },
    Commit { revision: i64, changes: Vec<Change> },
    Choose,
    Import { token: String, book: Value },
    Size { id: String },
    Cover { id: String, bytes: Option<Vec<u8>> },
    Backup,
    Inspect,
    Restore,
    Discard,
    Undo,
    Markdown { text: String },
    Automatic { enabled: Option<bool> },
}
fn execute(app: AppHandle, action: Action) -> Result<Value> {
    let state = app.state::<Desktop>();
    use Action::*;
    match action {
        Read { names } => return state.lock()?.read(&names),
        Commit { revision, changes } => state.lock()?.commit(revision, changes)?,
        Choose => {
            if let Some(path) = app
                .dialog()
                .file()
                .add_filter("PDF", &["pdf"])
                .blocking_pick_file()
            {
                return state.select(path.into_path()?);
            }
        }
        Import { token, mut book } => {
            let selection = state
                .selected
                .lock()
                .map_err(|_| anyhow::anyhow!("Selection unavailable"))?;
            let (_, path) = selection
                .as_ref()
                .filter(|(key, _)| *key == token)
                .context("Choose the PDF again.")?;
            let mut source = File::open(path)?;
            drop(selection);
            ensure!(
                book.is_object() && source.metadata()?.is_file(),
                "Invalid import"
            );
            let size = source.metadata()?.len();
            let key = Uuid::new_v4().to_string();
            let mut lib = state.lock()?;
            let dest = media(&lib.root, &key)?;
            let result = (|| -> Result<()> {
                let mut out = File::options()
                    .read(true)
                    .write(true)
                    .create_new(true)
                    .open(dest)?;
                ensure!(
                    std::io::copy(&mut source, &mut out)? == size,
                    "Incomplete copy"
                );
                archive::pdf(&mut out)?;
                out.sync_all()?;
                archive::sync_dir(&lib.root.join("media"))?;
                book["mediaId"] = json!(key);
                lib.add_book(&book)
            })();
            if result.is_err() {
                let _ = lib.cleanup();
            }
            result?;
            return Ok(book);
        }
        Size { id } => return Ok(json!(fs::metadata(media(&state.root, &id)?)?.len())),
        Cover { id, bytes } => {
            ensure!(media(&state.root, &id)?.is_file(), "Missing book");
            let path = state.root.join("covers").join(id);
            if let Some(bytes) = bytes {
                ensure!(bytes.len() <= 4 * 1024 * 1024, "Invalid thumbnail");
                let mut file = tempfile::NamedTempFile::new_in(state.root.join("covers"))?;
                file.write_all(&bytes)?;
                file.persist(path)?;
            } else if path.exists() {
                fs::remove_file(path)?;
            }
        }
        Backup => {
            state.cancel.store(false, Ordering::Relaxed);
            save(&app, "sophia", |out| {
                archive::export(&*state.lock()?, out, &state.cancel)
            })?;
        }
        Inspect => {
            state.cancel.store(false, Ordering::Relaxed);
            let path = app
                .dialog()
                .file()
                .add_filter("Sophia", &["sophia"])
                .blocking_pick_file()
                .context("Operation cancelled.")?
                .into_path()?;
            let file = File::open(path)?;
            ensure!(file.metadata()?.is_file(), "Invalid backup");
            let pending = archive::inspect(file)?;
            let records = json!(pending.1.records);
            *state
                .pending
                .lock()
                .map_err(|_| anyhow::anyhow!("Restore unavailable"))? = Some(pending);
            return Ok(records);
        }
        Restore => {
            let pending = state
                .pending
                .lock()
                .map_err(|_| anyhow::anyhow!("Restore unavailable"))?
                .take()
                .context("Select a backup")?;
            let mut lib = state.lock()?;
            if let Err(error) = archive::restore(&mut lib, pending, &state.cancel) {
                let _ = lib.cleanup();
                return Err(error);
            }
        }
        Discard => {
            state
                .pending
                .lock()
                .map_err(|_| anyhow::anyhow!("Restore unavailable"))?
                .take();
        }
        Undo => state.lock()?.switch(None)?,
        Markdown { text } => save(&app, "md", |out| Ok(out.write_all(text.as_bytes())?))?,
        Automatic { enabled } => {
            let lib = state.lock()?;
            if let Some(enabled) = enabled {
                lib.db.execute("UPDATE state SET automatic=?", [enabled])?;
            }
            return Ok(json!(lib.db.query_row(
                "SELECT automatic FROM state",
                [],
                |r| r.get::<_, bool>(0)
            )?));
        }
    }
    Ok(Value::Null)
}
#[tauri::command]
async fn library_action(app: AppHandle, action: Action) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || execute(app, action).map_err(|e| e.to_string()))
        .await
        .map_err(|e| e.to_string())?
}
#[tauri::command]
fn cancel_archive(state: tauri::State<Desktop>) {
    state.cancel.store(true, Ordering::Relaxed)
}

// A chosen PDF is readable through its one-time token so the import form can preview it.
fn chunk(root: &Path, selected: Option<&(String, PathBuf)>, path: &str) -> Result<Vec<u8>> {
    let (id, part) = path
        .trim_start_matches('/')
        .split_once('/')
        .context("Missing offset")?;
    let mut file = match selected.filter(|(token, _)| token == id) {
        Some((_, chosen)) => File::open(chosen)?,
        None => {
            let pdf = media(root, id)?;
            if part == "cover" {
                return Ok(fs::read(root.join("covers").join(id))?);
            }
            File::open(pdf)?
        }
    };
    file.seek(SeekFrom::Start(part.parse()?))?;
    let mut bytes = Vec::new();
    file.take(2 * 1024 * 1024).read_to_end(&mut bytes)?;
    Ok(bytes)
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.show();
                let _ = w.set_focus();
            }
        }))
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri::plugin::Builder::<tauri::Wry>::new("navigation")
                .on_navigation(|_, url| {
                    matches!(
                        (url.scheme(), url.host_str()),
                        ("tauri", Some("localhost")) | ("http", Some("tauri.localhost"))
                    ) || (cfg!(debug_assertions)
                        && url.origin().ascii_serialization() == "http://localhost:5173")
                })
                .build(),
        )
        .setup(|app| {
            if let Some(key) = option_env!("SOPHIA_UPDATER_PUBLIC_KEY")
                .map(str::trim)
                .filter(|v| !v.is_empty())
            {
                app.handle()
                    .plugin(tauri_plugin_updater::Builder::new().pubkey(key).build())?;
            }
            let root = app.path().app_data_dir()?;
            app.manage(Desktop {
                library: Mutex::new(Library::open(root.clone())?),
                root,
                selected: Mutex::default(),
                pending: Mutex::default(),
                cancel: AtomicBool::default(),
            });
            app.get_webview_window("main")
                .ok_or("Missing window")?
                .show()?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = event {
                if let Some(path) = paths.first() {
                    let result = window
                        .state::<Desktop>()
                        .select(path.clone())
                        .map_err(|e| e.to_string());
                    let _ = window.emit("pdf-drop", result);
                }
            }
        })
        .register_asynchronous_uri_scheme_protocol("sophia", |ctx, req, responder| {
            let state = ctx.app_handle().state::<Desktop>();
            let root = state.root.clone();
            let selected = state.selected.lock().ok().and_then(|s| s.clone());
            tauri::async_runtime::spawn_blocking(move || {
                let bytes = chunk(&root, selected.as_ref(), req.uri().path());
                let origin = if cfg!(debug_assertions) {
                    "http://localhost:5173"
                } else if cfg!(windows) {
                    "http://tauri.localhost"
                } else {
                    "tauri://localhost"
                };
                let response = tauri::http::Response::builder()
                    .status(if bytes.is_ok() { 200 } else { 404 })
                    .header("Access-Control-Allow-Origin", origin)
                    .header("Cache-Control", "no-store")
                    .header("Content-Type", "application/octet-stream")
                    .body(bytes.unwrap_or_default())
                    .unwrap_or_default();
                responder.respond(response);
            });
        })
        .invoke_handler(tauri::generate_handler![
            library_action,
            cancel_archive,
            updates::update
        ])
        .run(tauri::generate_context!())
        .expect("Could not start Sophia");
}
