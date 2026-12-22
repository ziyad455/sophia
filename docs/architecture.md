# Desktop architecture

```mermaid
flowchart LR
 UI[React library and reader] -->|Typed actions| Core[Tauri Rust core]
 Core --> DB[(SQLite)]
 Core --> Files[Managed PDFs and covers]
 Core --> Dialog[Native file dialogs]
 UI --> Search[Search worker]
 UI --> PDF[EmbedPDF]
 PDF -->|2 MiB reads| Core
 PDF -->|Transfer buffer| Worker[PDFium WASM worker]
 Core -->|Optional signed updates| GitHub[GitHub Releases]
```

Only the main local window receives event subscription and fullscreen permissions. The frontend has no shell, SQL, generic filesystem or updater plugin access. The production CSP permits local assets, WASM compilation, blob workers, IPC and the managed document protocol. Font fallback downloads are disabled. Vite runs only for development and bundling.

## Library transactions

The action union in frontend/src/local/desktop.ts corresponds to the Rust Action enum. Blocking file and database work runs on a blocking worker. The frontend serializes reader transactions, reads requested collections at a revision and sends changed rows back together. Rust holds one connection under a mutex and rejects stale revisions. The search worker receives annotations from the main window. Whole collections still cross IPC for metadata reads. Profile this before increasing library size.

The permanent identifier is **io.github.ziyad455.sophia**. Tauri resolves app_data_dir at runtime. See the [user guide](../README.md#updates-and-removal) for locations. Never change the identifier or executable name casually.

| Resource | Purpose |
| --- | --- |
| library.sqlite3, state | One row stores the active slot, revision, recovery direction and automatic update preference. |
| library.sqlite3, records | Primary key combines slot, collection kind and ID. JSON preserves the existing books, highlights with rectangles, notes, bookmarks, settings and dormant tracks. Generated owner and media columns are indexed. |
| media/UUID | Managed copies, including opaque files preserved from legacy backups. |
| covers/UUID | Optional first-page thumbnails keyed by managed media ID. |

Schema creation runs in a transaction at user_version 0. Add a new numbered migration and upgrade test before increasing version 1. Startup runs quick_check and refuses future versions. Rust verifies book and highlight ownership before commit. Deleting a highlight detaches its notes with quote and geometry in the same batch. Book deletion removes dependent rows. Cleanup considers both slots. Failed cleanup can leave unreferenced files until restart.

## Files and backups

A native picker or drop selects the source. Rust holds the path and returns an opaque token. Until import, that token also reads the chosen file through the managed document protocol so the import page can show its cover and suggest details. No other outside path is readable. It creates a fresh managed copy, verifies length and PDF envelope, syncs it and commits the metadata. The source stays untouched. Only canonical UUIDs resolve to managed paths. Save dialogs select destinations outside the library. A temporary file alongside the destination is synced before replacement.

Version 1 starts with a four-byte little-endian manifest length, up to 32 MiB of JSON, then concatenated media. SHA-256 covers each MiB of each file. Export hashes first and checks again during streaming. Restore checks inventory, IDs, exact length and record shapes, then copies to new UUIDs and verifies staged bytes and PDF envelopes. Archive names never become paths. SQLite replaces the inactive slot and changes the active pointer atomically. Undo and redo flip the pointer. Window state, update settings and derived covers stay outside portable backups.

## Reader

The pinned EmbedPDF 2.14.4 URL loader requires a complete ArrayBuffer. The guarded Vite transform in frontend/scripts/pdfium-transfer.ts fills one buffer through sequential offset requests to the sophia protocol and transfers ownership to the worker. PDFium copies into its own heap. This bounds individual responses while retaining a document-sized allocation. The existing virtual pages, tiles, text selection, worker disposal and serial thumbnail queue remain. Review the transform on every engine upgrade. A scan can still exceed WebView memory. See [measurements](context/verification-strategy.md).
