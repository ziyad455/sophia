# Sophia desktop migration report

**2026-12-21 · 1.0.0 unreleased.** The repository now builds a Tauri v2 desktop application. Public distribution remains gated by platform validation and signing.

## Change inventory

| Area | Implementation |
| --- | --- |
| Host | src-tauri/Cargo.toml, Cargo.lock, build.rs, tauri.conf.json, icons and src/main.rs. Tauri, its single-instance, window-state, dialog and updater plugins, and the official TypeScript API and CLI. |
| Persistence | src-tauri/src/library.rs and schema.sql. Bundled SQLite through rusqlite. Serde JSON preserves portable records and geometry. UUIDs isolate files. Anyhow carries errors across the command boundary. |
| Backup | src-tauri/src/archive.rs, frontend/src/local/backup.ts and validate-backup.ts. SHA-256 per MiB, regex for PDF envelopes and tempfile for atomic exports. |
| Reader | frontend/src/local/desktop.ts, library.ts, covers.ts, pdf-source.ts, search.worker.ts, books/api.ts, ReaderPage.tsx, UploadPage.tsx, fullscreen hook and pdfium-transfer.ts. Existing React, EmbedPDF and worker rendering remain. |
| Retired | Browser database, OPFS, localStorage theme cache, service worker build and registration, manifest and PWA icons, browser download and archive worker, browser/CDP suites. Earlier architecture and measurements remain under docs/history. |
| Delivery | Root scripts, .github/workflows/ci.yml, scripts/release.mjs, scripts/signing-config.mjs, Updates.tsx, updates.rs and CHANGELOG.md. |

[Architecture and security](architecture.md) · [Commands and signing](desktop.md) · [Measurements and outstanding acceptance checks](context/verification-strategy.md)

## Evidence

- Baseline 29 frontend tests. Final 32 passing. TypeScript, Vite build, oxlint, Rust formatting, Clippy with warnings denied and diff whitespace checks passed. Vite warned about chunk sizes and externalized Node crypto in EmbedPDF.
- Six standard Rust tests and one opt-in large archive test passed together in release mode. The final large run exported in 0.94 seconds and restored in 1.21 seconds. Generated data only.
- The repeatable Xvfb test selected English text and saved a highlight and bookmark. SQLite integrity passed. The exported archive matched the three database book rows and both annotations. Every media hash and the exact archive length were verified.
- Ubuntu 24.04 x64 generated DEB and RPM at 9.87 MiB each and AppImage at 86.07 MiB. Local SHA256SUMS verified all three. The extracted DEB and temporary-extraction AppImage rendered the English fixture. RPM was not installed.
- The release script ran against synthetic filenames and placeholder signatures in a temporary directory. All generated checksums verified. This tests packaging conventions only. No signed deployment, GitHub workflow, tag or publication was performed.

## Remaining work

Run the platform matrix on clean systems, especially Windows 10/11 x64 and both ARM64 Linux package families. Validate native dialogs, Markdown, note editing, mixed-language selections, long sessions, large libraries, monitor changes, uninstall/reinstall and signed upgrades. Review startup and memory targets on reference hardware. Configure the permanent updater key and GitHub Actions secrets. SignPath approval is pending. No production key or certificate was generated.
