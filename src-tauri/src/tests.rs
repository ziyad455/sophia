use super::{archive::*, library::*};
use serde_json::json;
use std::{
    fs::{self, File},
    io::Write,
    sync::atomic::AtomicBool,
};
use tempfile::tempdir;
use uuid::Uuid;

const PDF: &[u8] = b"%PDF-1.7\nstartxref\n9\n%%EOF";
fn book(lib: &mut Library) -> String {
    let id = Uuid::new_v4().to_string();
    fs::write(media(&lib.root, &id).unwrap(), PDF).unwrap();
    lib.add_book(&json!({"id":id,"bookId":id,"userBookId":id,"mediaId":id,"title":"كتاب","language":"ar","addedAt":"2026-01-01T00:00:00Z","progressPercent":0,"currentPage":1})).unwrap();
    id
}
#[test]
fn migration_reopen_and_interrupted_import() {
    let temp = tempdir().unwrap();
    let mut lib = Library::open(temp.path().into()).unwrap();
    let id = book(&mut lib);
    let stale = media(temp.path(), &Uuid::new_v4().to_string()).unwrap();
    fs::write(&stale, b"partial").unwrap();
    drop(lib);
    let lib = Library::open(temp.path().into()).unwrap();
    assert!(!stale.exists());
    assert!(media(temp.path(), &id).unwrap().exists());
    assert_eq!(
        lib.snapshot(&["books".into()]).unwrap()["books"][0]["id"],
        id
    );
    assert!(media(temp.path(), "../bad").is_err());
}
#[test]
fn round_trip_undo_and_corruption() {
    let temp = tempdir().unwrap();
    let mut lib = Library::open(temp.path().into()).unwrap();
    let id = book(&mut lib);
    let path = temp.path().join("old.sophia");
    let cancel = AtomicBool::new(false);
    export(&lib, &mut File::create(&path).unwrap(), &cancel).unwrap();
    book(&mut lib);
    let load = || inspect(File::open(&path).unwrap()).unwrap();
    restore(&mut lib, load(), &cancel).unwrap();
    assert_eq!(lib.snapshot(&["books".into()]).unwrap()["books"].len(), 1);
    lib.switch(None).unwrap();
    assert_eq!(lib.snapshot(&["books".into()]).unwrap()["books"].len(), 2);
    lib.switch(None).unwrap();
    let mut bytes = fs::read(&path).unwrap();
    *bytes.last_mut().unwrap() ^= 1;
    fs::write(&path, bytes).unwrap();
    assert!(restore(&mut lib, load(), &cancel).is_err());
    assert_eq!(
        lib.snapshot(&["books".into()]).unwrap()["books"][0]["id"],
        id
    );
    File::options()
        .append(true)
        .open(&path)
        .unwrap()
        .write_all(b"!")
        .unwrap();
    assert!(inspect(File::open(path).unwrap()).is_err());
}

#[test]
fn original_web_writer_and_stale_edits() {
    let dir = tempdir().unwrap();
    let mut lib = Library::open(dir.path().into()).unwrap();
    let file = File::open("../frontend/tests/fixtures/web-v1.bin").unwrap();
    restore(&mut lib, inspect(file).unwrap(), &AtomicBool::new(false)).unwrap();
    let rows = lib.snapshot(&["books".into(), "bookmarks".into()]).unwrap();
    let row = &rows["books"][0];
    assert_eq!(row["title"], "كتاب");
    let key = row["mediaId"].as_str().unwrap();
    assert_eq!(
        super::chunk(dir.path(), None, &format!("/{key}/0")).unwrap(),
        include_bytes!("../../frontend/tests/fixtures/arabic.pdf")
    );
    let delete = json!([{"kind":"books","id":row["id"]}]);
    assert!(lib
        .commit(0, serde_json::from_value(delete.clone()).unwrap())
        .is_err());
    assert!(lib
        .commit(1, serde_json::from_value(delete).unwrap())
        .is_err());
    assert_eq!(lib.state().unwrap().1, 1);
    lib.commit(1,serde_json::from_value(json!([{"kind":"bookmarks","id":rows["bookmarks"][0]["id"]},{"kind":"books","id":row["id"]}])).unwrap()).unwrap();
    assert!(!media(dir.path(), key).unwrap().exists());
}

#[test]
fn rejects_future_schema_and_unsafe_paths() {
    let dir = tempdir().unwrap();
    let lib = Library::open(dir.path().into()).unwrap();
    lib.db.execute_batch("PRAGMA user_version=2").unwrap();
    drop(lib);
    assert!(Library::open(dir.path().into()).is_err());
    assert!(super::chunk(dir.path(), None, "/../library.sqlite3").is_err());
}

#[test]
fn previews_only_the_chosen_pdf() {
    let dir = tempdir().unwrap();
    let outside = tempdir().unwrap();
    let path = outside.path().join("chosen.pdf");
    fs::write(&path, PDF).unwrap();
    let chosen = ("token".to_string(), path);
    assert_eq!(
        super::chunk(dir.path(), Some(&chosen), "/token/0").unwrap(),
        PDF
    );
    assert_eq!(
        super::chunk(dir.path(), Some(&chosen), "/token/5").unwrap(),
        &PDF[5..]
    );
    assert!(super::chunk(dir.path(), Some(&chosen), "/other/0").is_err());
    assert!(super::chunk(dir.path(), None, "/token/0").is_err());
}

#[test]
fn cancel_keeps_library() {
    let dir = tempdir().unwrap();
    let mut lib = Library::open(dir.path().into()).unwrap();
    let id = book(&mut lib);
    let file = File::open("../frontend/tests/fixtures/web-v1.bin").unwrap();
    assert!(restore(&mut lib, inspect(file).unwrap(), &AtomicBool::new(true)).is_err());
    assert_eq!(
        lib.snapshot(&["books".into()]).unwrap()["books"][0]["id"],
        id
    );
}

#[test]
#[ignore = "set SOPHIA_LARGE_PDF to a generated fixture"]
fn large_portable_backup() {
    let temp = tempdir().unwrap();
    let mut lib = Library::open(temp.path().into()).unwrap();
    let id = book(&mut lib);
    let size = fs::copy(
        std::env::var("SOPHIA_LARGE_PDF").unwrap(),
        media(temp.path(), &id).unwrap(),
    )
    .unwrap();
    let path = temp.path().join("large.sophia");
    let cancel = AtomicBool::new(false);
    let start = std::time::Instant::now();
    export(&lib, &mut File::create(&path).unwrap(), &cancel).unwrap();
    println!("exported {size} bytes in {:?}", start.elapsed());
    let start = std::time::Instant::now();
    restore(
        &mut lib,
        inspect(File::open(path).unwrap()).unwrap(),
        &cancel,
    )
    .unwrap();
    println!("restored in {:?}", start.elapsed());
    let rows = lib.snapshot(&["books".into()]).unwrap();
    let new_id = rows["books"][0]["mediaId"].as_str().unwrap();
    assert_ne!(id, new_id);
    assert_eq!(
        fs::metadata(media(temp.path(), new_id).unwrap())
            .unwrap()
            .len(),
        size
    );
}

#[test]
fn preserves_orphaned_library_if_database_is_missing() {
    let temp = tempdir().unwrap();
    let id = Uuid::new_v4().to_string();
    fs::create_dir(temp.path().join("media")).unwrap();
    let path = media(temp.path(), &id).unwrap();
    fs::write(&path, PDF).unwrap();
    assert!(Library::open(temp.path().into()).is_err());
    assert_eq!(fs::read(path).unwrap(), PDF);
}
