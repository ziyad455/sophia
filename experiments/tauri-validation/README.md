# Isolated Sophia desktop validation

> **Web direction supersedes desktop work — 2026-12-13.** FROZEN HISTORICAL EXPERIMENT: further native validation, Rust work, Electron evaluation and desktop packaging are canceled. Do not run the commands below as current project work.

**Experimental code, not the production migration or a public Sophia installer.**
This directory has its own package manifests, lockfiles, native identifier,
SQLite database and managed files. Legacy `frontend/`, `backend/` and data remain
untouched. Product requirements do not imply that this harness implements the MVP.

See [measured results](../../docs/plans/tauri-validation-results.md),
[validation plan](../../docs/plans/tauri-validation-plan.md) and
[architecture status](../../docs/architecture.md).

## Contributor commands

Run commands from this directory. Build-time requirements are Node/npm, Rust and
the official Ubuntu Tauri development SDK. These are contributor requirements;
future readers must need only a normal application installation.

```sh
npm ci
npm run test:fixtures
# Optional: generates the ~482 MB, 1,000-page fixture; requires disk space.
npm run test:fixtures -- --large
npm run build
./scripts/native-env.sh cargo test --manifest-path src-tauri/Cargo.toml --all-features --locked
./scripts/native-env.sh cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets --all-features --locked -- -D warnings
./scripts/native-env.sh npm run tauri -- build --bundles deb
```

`native-env.sh` uses the session's optional `/tmp` toolchain/sysroot if present;
otherwise it delegates to the normal installed SDK. It does not install packages.
In this session sudo was unavailable, so Rust and Ubuntu development packages
were extracted under `/tmp`; nothing was added to the production app. The package
list is retained in `evidence/sdk-packages.txt`. Use the official
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/#linux) for a normal
contributor machine. This temporary sysroot is not a product distribution method.

## Native smoke measurements

Requires access to an actual graphical session. The runner launches the release
binary with a separate disposable data directory, samples descendants through
`/proc` every second, records process-tree PSS/RSS/CPU counters and terminates the
smoke instance after its report. No development HTTP server is needed.

```sh
node scripts/run-probe.mjs wayland 90000
SOPHIA_FILE_TRANSPORT=protocol node scripts/run-probe.mjs x11 90000
# Known failing large-file experiments: preserve diagnostics, do not count as passes.
SOPHIA_PROBE_BOOKS=large-scanned.pdf node scripts/run-probe.mjs wayland 90000
```

`x11` on a Wayland desktop exercises XWayland, not a real X11 login. The script's
`finished` flag means its sequence ended; individual timeout/error events still
count as failures. One-second peaks can miss short allocations, and descendants
may disappear between samples. It is not a latency percentile or leak detector.
A SIGKILL report cannot certify peak memory or identify the killer.

The optional `protocol` transport avoids command-response PDF IPC but still reads
the entire PDF in Rust and the current renderer buffers it again. It has **no
proven range-loading behavior** and is not a production solution. Audio uses raw
IPC bytes and a Blob URL; it is also a full-buffer diagnostic path.

Without auto-probe environment variables the native window offers diagnostic
import, annotation, line-detection, audio and search controls. File dialogs,
pointer text selection, zoom/rotation geometry and quality require real native
interaction verification; automated extraction is not selection evidence.

## Fixtures and evidence

`fixtures/english.pdf` and `arabic.pdf` are self-authored synthetic text fixtures
printed from the adjacent HTML using headless Chrome and DejaVu Sans.
`fixtures/scan.png` is an Arabic HTML screenshot at 1200×1600. Generated scan PDFs
repeat its raster without OCR/text objects. `scripts/fixtures.mjs` creates the
20-page scan and optional 1,000-page low-noise scan, plus a ten-second PCM test
signal. **The tone is not the promised classical collection.** The fixture
manifests retain hashes; the earlier ~991 MB stress fixture is listed as generated
but has not been runtime-tested. No real scanned-book corpus has been certified.

`evidence/*.json` and logs preserve seven runs including failures. Raw disposable
libraries, binaries and generated large PDFs remain ignored. `artifacts.json`
identifies the current binary/DEB/lockfiles; early baseline runs did not record a
binary hash and predate the disposal/protocol modifications. Do not treat all
runs as a controlled single-variable comparison. `src/vendor/` is a copied legacy
reader subset; only the experimental helper's WASM import and disposal seam were
adapted. Do not silently copy these changes back to the production frontend.

## Known limitations

- Large-PDF IPC loading misses opening and memory budgets; protocol runs were killed.
- Nine core tests cover bounded detection, geometry/note preservation, reopening
  SQLite and Arabic/English sample matching, not the complete production model.
- Detector is simple threshold/row projection, not an accuracy-validated algorithm.
- Import path input, absolute paths, schema, signature checks, whole-buffer media,
  caches and diagnostic controls are not production-hardened contracts.
- Generated .deb was built/inspected, not installed on a clean system.
- Real X11, reference hardware, codec collection, native pointer tests, cold start,
  background CPU and 4–5-hour sessions remain gates. No full migration is approved.
