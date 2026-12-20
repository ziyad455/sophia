use crate::{
    scan,
    store::{Book, Mark, Store},
};
use std::{
    io::Read,
    path::PathBuf,
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc, Mutex,
    },
};
use tauri::{Manager, State};
#[derive(Clone)]
struct NativeState {
    db: Arc<Mutex<Store>>,
    root: PathBuf,
    generation: Arc<AtomicU64>,
}
async fn blocking<T: Send + 'static>(
    f: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn import_artifact(source: String, state: State<'_, NativeState>) -> Result<Book, String> {
    let state = state.inner().clone();
    blocking(move || {
        let input = PathBuf::from(source);
        let metadata = std::fs::metadata(&input).map_err(|e| e.to_string())?;
        if !metadata.is_file() || metadata.len() > 2 * 1024 * 1024 * 1024 {
            return Err("not a regular file or over 2 GiB experimental limit".into());
        }
        let mut f = std::fs::File::open(&input).map_err(|e| e.to_string())?;
        let mut magic = [0u8; 16];
        let n = f.read(&mut magic).map_err(|e| e.to_string())?;
        let kind = if magic[..n].starts_with(b"%PDF-") {
            "pdf"
        } else if magic[..n].starts_with(b"RIFF")
            || magic[..n].starts_with(b"ID3")
            || magic[..n].starts_with(b"OggS")
            || magic[..n].starts_with(b"fLaC")
        {
            "audio"
        } else {
            return Err("PoC accepts PDF, WAV, ID3 MP3, Ogg or FLAC signatures".into());
        };
        let id = uuid::Uuid::new_v4().to_string();
        let path = state.root.join("files").join(&id);
        std::fs::copy(&input, &path).map_err(|e| e.to_string())?;
        let b = Book {
            id,
            title: input
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("Imported file")
                .into(),
            kind: kind.into(),
            path: path.to_string_lossy().into(),
        };
        let result = state.db.lock().map_err(|e| e.to_string())?.add_book(&b);
        if let Err(e) = result {
            let _ = std::fs::remove_file(path);
            return Err(e);
        }
        Ok(b)
    })
    .await
}
#[tauri::command]
async fn list_books(state: State<'_, NativeState>) -> Result<Vec<Book>, String> {
    let s = state.inner().clone();
    blocking(move || s.db.lock().map_err(|e| e.to_string())?.books()).await
}
#[tauri::command]
async fn read_artifact(
    id: String,
    state: State<'_, NativeState>,
) -> Result<tauri::ipc::Response, String> {
    let s = state.inner().clone();
    blocking(move || {
        let path: String =
            s.db.lock()
                .map_err(|e| e.to_string())?
                .db
                .query_row("SELECT path FROM books WHERE id=?1", [id], |r| r.get(0))
                .map_err(|e| e.to_string())?;
        let p = std::fs::canonicalize(path).map_err(|e| e.to_string())?;
        if !p.starts_with(s.root.join("files")) {
            return Err("outside managed files".into());
        }
        Ok(tauri::ipc::Response::new(
            std::fs::read(p).map_err(|e| e.to_string())?,
        ))
    })
    .await
}
#[tauri::command]
async fn save_highlight(mark: Mark, state: State<'_, NativeState>) -> Result<(), String> {
    let s = state.inner().clone();
    blocking(move || s.db.lock().map_err(|e| e.to_string())?.save(&mark)).await
}
#[tauri::command]
async fn list_highlights(
    book_id: String,
    state: State<'_, NativeState>,
) -> Result<Vec<Mark>, String> {
    let s = state.inner().clone();
    blocking(move || s.db.lock().map_err(|e| e.to_string())?.marks(&book_id)).await
}
#[tauri::command]
async fn add_note(
    mark_id: String,
    content: String,
    state: State<'_, NativeState>,
) -> Result<(), String> {
    let s = state.inner().clone();
    blocking(move || {
        s.db.lock().map_err(|e| e.to_string())?.add_note(
            &uuid::Uuid::new_v4().to_string(),
            &mark_id,
            &content,
        )
    })
    .await
}
#[tauri::command]
async fn delete_highlight(id: String, state: State<'_, NativeState>) -> Result<(), String> {
    let s = state.inner().clone();
    blocking(move || s.db.lock().map_err(|e| e.to_string())?.delete(&id)).await
}
#[tauri::command]
async fn seed_corpus(state: State<'_, NativeState>) -> Result<serde_json::Value, String> {
    let s = state.inner().clone();
    blocking(move || s.db.lock().map_err(|e| e.to_string())?.seed()).await
}
#[tauri::command]
async fn search(
    query: String,
    state: State<'_, NativeState>,
) -> Result<Vec<(String, String, String)>, String> {
    let s = state.inner().clone();
    blocking(move || s.db.lock().map_err(|e| e.to_string())?.search(&query)).await
}
#[tauri::command]
async fn detect_lines(
    body: tauri::ipc::Request<'_>,
    state: State<'_, NativeState>,
) -> Result<serde_json::Value, String> {
    let bytes = match body.body() {
        tauri::ipc::InvokeBody::Raw(b) => b.clone(),
        _ => return Err("raw PNG bytes required".into()),
    };
    if bytes.len() > 32 * 1024 * 1024 {
        return Err("raster too large".into());
    }
    let s = state.inner().clone();
    let job = s.generation.fetch_add(1, Ordering::Relaxed) + 1;
    blocking(move||{let started=std::time::Instant::now();let mut reader=image::ImageReader::new(std::io::Cursor::new(bytes)).with_guessed_format().map_err(|e|e.to_string())?;let mut limits=image::Limits::default();limits.max_image_width=Some(4096);limits.max_image_height=Some(8192);limits.max_alloc=Some(128*1024*1024);reader.limits(limits);let image=reader.decode().map_err(|e|e.to_string())?.to_luma8();let bands=scan::detect(image.as_raw(),image.width(),image.height(),&s.generation,job)?;Ok(serde_json::json!({"width":image.width(),"height":image.height(),"bands":bands,"elapsedMs":started.elapsed().as_secs_f64()*1000.0,"algorithm":"experimental threshold/row projection"}))}).await
}
#[tauri::command]
fn cancel_detection(state: State<'_, NativeState>) {
    state.generation.fetch_add(1, Ordering::Relaxed);
}
#[tauri::command]
fn probe_info(state: State<'_, NativeState>) -> serde_json::Value {
    serde_json::json!({"prototype":true,"dataRoot":state.root,"sqlite":rusqlite::version(),"session":std::env::var("XDG_SESSION_TYPE").ok(),"display":std::env::var("DISPLAY").ok(),"wayland":std::env::var("WAYLAND_DISPLAY").ok(),"autoProbe":std::env::var("SOPHIA_PROBE_FIXTURES").ok(),"autoBooks":std::env::var("SOPHIA_PROBE_BOOKS").ok(),"fileTransport":std::env::var("SOPHIA_FILE_TRANSPORT").unwrap_or_else(|_|"ipc".into())})
}
#[tauri::command]
async fn record_evidence(
    payload: serde_json::Value,
    state: State<'_, NativeState>,
) -> Result<(), String> {
    let s = state.inner().clone();
    blocking(move || {
        let bytes = serde_json::to_vec_pretty(&payload).map_err(|e| e.to_string())?;
        if bytes.len() > 1024 * 1024 {
            return Err("diagnostic record too large".into());
        }
        std::fs::write(s.root.join("last-probe.json"), bytes).map_err(|e| e.to_string())
    })
    .await
}
pub fn run() {
    tauri::Builder::default()
        .register_asynchronous_uri_scheme_protocol("sophia", |context, request, responder| {
            if context.webview_label() != "main" {
                responder.respond(
                    tauri::http::Response::builder()
                        .status(403)
                        .body(Vec::<u8>::new())
                        .expect("constant response"),
                );
                return;
            }
            let state = context.app_handle().state::<NativeState>().inner().clone();
            tauri::async_runtime::spawn_blocking(move || {
                let response = (|| -> Result<tauri::http::Response<Vec<u8>>, String> {
                    let id = request.uri().path().trim_start_matches('/');
                    uuid::Uuid::parse_str(id).map_err(|_| "invalid artifact id")?;
                    if request.method() != tauri::http::Method::GET
                        && request.method() != tauri::http::Method::HEAD
                    {
                        return Err("unsupported method".into());
                    }
                    let origin = request
                        .headers()
                        .get("Origin")
                        .and_then(|v| v.to_str().ok())
                        .unwrap_or("tauri://localhost");
                    if ![
                        "tauri://localhost",
                        "http://tauri.localhost",
                        "https://tauri.localhost",
                    ]
                    .contains(&origin)
                    {
                        return Err("untrusted origin".into());
                    }
                    let stored: String = state
                        .db
                        .lock()
                        .map_err(|e| e.to_string())?
                        .db
                        .query_row(
                            "SELECT path FROM books WHERE id=?1 AND kind='pdf'",
                            [id],
                            |r| r.get(0),
                        )
                        .map_err(|e| e.to_string())?;
                    let path = std::fs::canonicalize(stored).map_err(|e| e.to_string())?;
                    if !path.starts_with(state.root.join("files")) {
                        return Err("outside managed files".into());
                    }
                    let length = std::fs::metadata(&path).map_err(|e| e.to_string())?.len();
                    // Control experiment: avoids command-response IPC but the installed SDK still fetches the entire file.
                    let body = if request.method() == tauri::http::Method::HEAD {
                        Vec::new()
                    } else {
                        std::fs::read(path).map_err(|e| e.to_string())?
                    };
                    eprintln!("PROTOCOL {} {} bytes", request.method(), length);
                    tauri::http::Response::builder()
                        .header("Content-Type", "application/pdf")
                        .header("Content-Length", length)
                        .header("Access-Control-Allow-Origin", origin)
                        .body(body)
                        .map_err(|e| e.to_string())
                })();
                responder.respond(response.unwrap_or_else(|_| {
                    tauri::http::Response::builder()
                        .status(404)
                        .body(Vec::<u8>::new())
                        .expect("constant response")
                }));
            });
        })
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let root = if let Ok(path) = std::env::var("SOPHIA_VALIDATION_DATA") {
                PathBuf::from(path)
            } else {
                app.path().app_data_dir()?
            };
            std::fs::create_dir_all(root.join("files"))?;
            let store =
                Store::open(&root.join("PROTOTYPE.sqlite")).map_err(std::io::Error::other)?;
            app.manage(NativeState {
                db: Arc::new(Mutex::new(store)),
                root,
                generation: Arc::new(AtomicU64::new(0)),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            import_artifact,
            list_books,
            read_artifact,
            save_highlight,
            list_highlights,
            add_note,
            delete_highlight,
            detect_lines,
            cancel_detection,
            probe_info,
            record_evidence,
            seed_corpus,
            search
        ])
        .run(tauri::generate_context!())
        .expect("isolated validation app runtime");
}
