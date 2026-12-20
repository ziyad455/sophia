fn main() {
    #[cfg(feature = "desktop")]
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "import_artifact",
            "list_books",
            "read_artifact",
            "save_highlight",
            "list_highlights",
            "add_note",
            "delete_highlight",
            "detect_lines",
            "probe_info",
            "record_evidence",
            "seed_corpus",
            "search",
            "cancel_detection",
        ]),
    ))
    .expect("validation application build configuration");
}
