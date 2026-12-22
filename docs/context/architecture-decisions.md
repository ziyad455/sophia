# Desktop decisions · 2026-12-21

1. Tauri v2 hosts the existing React reader. Keep EmbedPDF/PDFium and its worker. Bounded reads address the [historical IPC failures](../history/tauri-validation-results.md). A renderer replacement requires separate approval.
2. Rust owns SQLite and managed files under the permanent identifier io.github.ziyad455.sophia. Retain version 1 archives and undo. Browser test profiles remain untouched. No automatic migration.
3. Ship only Windows x64 and Linux x64 and ARM64. Stable signed updates require user consent. System packages remain managed externally. No public release without manual review.

See the [implementation](../architecture.md). [Former web decisions](../history/web/context/architecture-decisions.md) are archived.
