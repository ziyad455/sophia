# Changelog

## 1.0.0 · Unreleased

- Move the existing Arabic and English PDF reader to Tauri v2 on Windows and Linux.
- Store the library in SQLite and managed files. Retain version 1 backups and restore undo.
- Add desktop dialogs, window state, single-instance launch and optional signed update checks.
- Retire browser distribution and PWA storage.
- Redesign the import page with a cover preview and suggest the title, author and language from the chosen PDF.
- Add one-command installers for Linux and Windows that verify each download against SHA256SUMS.
- Replace the application icon with the portrait mark and make dropdown menus follow the theme.
