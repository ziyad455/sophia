# Desktop verification · 2026-12-21

Use disposable OS users, generated PDFs and a clean library. Keep the old [web evidence](../history/web-validation-results.md) and [Tauri experiments](../history/tauri-validation-results.md) separate from current results.

## Observations

Ubuntu 24.04 x64 with a temporary WebKitGTK development SDK, Xvfb and no accelerated DRI3. The release executable was exercised directly and extracted from a DEB. No system package installation was performed. A missing updater configuration caused an initial startup failure. Rebuilding and skipping updater registration without a public key resolved the unsigned launch. The English page and three thumbnails rendered. The native picker imported the Arabic fixture, bringing the seeded database from three books to four. Arabic text displayed in the reader. A second run selected English text, displayed the passage toolbar, saved a bookmark and a highlight in SQLite and exported a three-book archive through the native dialog. Independent parsing verified every media checksum and the exact end of file. The fullscreen control hid the fullscreen button and Escape restored it. Xvfb without a window manager does not establish real monitor coverage.

The final x64 build produced a DEB, RPM and AppImage. Local SHA-256 checks passed. The DEB contains a desktop entry and declares libwebkit2gtk-4.1-0 and libgtk-3-0. Its executable resolved both libraries on this host. The AppImage displayed the English page with APPIMAGE_EXTRACT_AND_RUN=1 and logged a missing GStreamer appsink warning. FUSE mounting and the RPM runtime were not verified. A standalone rebundle had warned about a missing bundle marker. The final combined build completed without that warning. Updater installation remains unverified.

The original 482,302,814-byte historical fixture was unavailable. A replacement 481,937,150-byte synthetic scan repeats a grayscale raster across 1,000 pages. An isolated DEB run used preseeded metadata and a cached placeholder cover to isolate opening from cover generation. Screenshots roughly every 0.56 seconds and summed process RSS for Sophia and its two WebKit children gave these observations.

| Observation | Value |
| --- | --- |
| Library startup | Still opening at 3.20 s, click at 3.31 s opened the book. Three-second goal unconfirmed. |
| Click to readable first page | Loading at 4.07 s, visible at 4.63 s |
| Highest sampled summed RSS | 1,669 MiB |
| Summed RSS near 18 s | 1,094 MiB, slightly over the 1 GiB goal |
| Four seconds after returning to library | 574 MiB |
| Native test export and restore, separate release-mode run | 0.84 s and 1.37 s |

RSS double-counts shared pages and sampling misses transient peaks. These results do not establish a long-session memory bound. A concurrent packaging attempt left an older executable that failed updater initialization. The extracted DEB was used for the successful scan run. Do not compare this synthetic scan directly with the historical fixture.

The original v1 JavaScript writer ran with Node Blob and Web Crypto using the Arabic fixture instead of OPFS. The resulting tests/fixtures/web-v1.bin exercises a book without mediaId and a bookmark. Frontend tests cover metadata validation, selection geometry, theme colors, quality scaling and protocol offsets. Rust tests cover schema creation and reopening, future versions, file cleanup and preservation, stale revisions, failed deletion rollback, undo/redo, canceled and corrupt restores, legacy bytes and chunk access. There was no prior released SQLite schema. No live browser profile was accessed.

Import page, 2026-12-21. The redesigned page, cover preview and suggested title, author and language were exercised in headless Chrome against the Vite build with a simulated desktop bridge and the real PDFium engine, using the three fixtures and two generated PDFs with usable and unusable metadata. A typed field survived choosing another file. The token-scoped preview route has a Rust test. Gap: the page, the themed dropdown and the drag highlight were not observed in WebKitGTK or WebView2, and the README import screenshot comes from that simulated run.

One-command installers, 2026-12-22. scripts/test-install.sh runs install.sh against a local fake release under dash: latest and pinned versions, DEB, RPM and AppImage selection, a tampered download, a file missing from SHA256SUMS and a repository without a release. Against GitHub the script reports that no release is published. scripts/test-install.ps1 covers the same cases for install.ps1 on the Windows runner. Gap: no installer has run against a real published release, and no package manager or NSIS installer was invoked by either script.

README screenshots, 2026-12-22. The shelf, reader and annotation images come from headless Chrome with a simulated desktop bridge and the real PDFium engine, using generated PDFs of public-domain books.

## Repeatable checks

For the optional Ubuntu x64 virtual-display regression install Xvfb, xauth, xdotool, ImageMagick, Python 3 and dbus-run-session. Run the following after building. Check the printed temporary directory for screenshots. Coordinates depend on desktop scaling, timing and English GTK dialog labels.

```sh
bash scripts/smoke-linux.sh
```

Run [the developer checks](../desktop.md) first. To include the large test, use Python 3 and Poppler on Linux with a fresh path and at least 3 GB free.

```sh
python3 scripts/scan-fixture.py /tmp/sophia-scan.pdf
SOPHIA_LARGE_PDF=/tmp/sophia-scan.pdf cargo test --manifest-path src-tauri/Cargo.toml --release --locked -- --include-ignored --nocapture
```

Run the following matrix on fresh machines with no development tools. Record exact OS, architecture, desktop, graphics, WebView and package versions for every result.

| Target | Required checks |
| --- | --- |
| Windows 10 22H2 and 11 x64 | Per-user NSIS, missing and existing WebView2, SmartScreen, Start menu, shortcut and uninstall data checkbox |
| Ubuntu 22.04 and 24.04 x64 and ARM64 | DEB and AppImage on native Wayland and X11, launcher, dependencies, FUSE and file dialogs |
| Fedora x64 and ARM64 | RPM and AppImage, system dependencies, Wayland and X11, launcher and file dialogs |

1. Install via GUI, disconnect and launch. Launch twice, move between displays, maximize, quit, disconnect a display and reopen. Confirm one visible window and correct bounds.
2. Import the three repository fixtures and a mixed PDF by picker and drop. Verify title editing, covers, ordering, deletion and unmodified sources. Test text selection in both directions, zoom, rotation, search, bookmarks, all moods, fullscreen and Escape. Reject passage actions on scans. Save page, passage and book notes. Delete an attached highlight and verify the writing remains. Reopen after restart, check progress and Markdown export.
3. Export a library, restore into another test profile, edit, undo, redo and restart. Try malformed IDs, bad hashes, a truncated file, read-only destinations, a full test volume and forced termination during import and restore. Check SQLite integrity and both slots after restarting. Never use personal data.
4. Repeat with hundreds of books, thousands of annotations and a four-hour reading session. Measure cold and warm cover generation, startup to clickable library, page latency, input delay, peak and steady process-tree PSS or private bytes, and memory after repeated book switches.
5. Rehearse a valid signed upgrade, a corrupted download, offline startup, opt-out and manual checks. Confirm no installation during reading. Test DEB and RPM upgrades through the system installer. Uninstall with default choices, reinstall and compare both library states. Verify original PDFs remain unchanged.

Clean-machine installations, upgrades, Windows, ARM64, Fedora, native Wayland/X11, distribution signing and the extended matrix remain release gates.
