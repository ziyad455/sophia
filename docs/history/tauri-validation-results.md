> Historical measurements only. Product scope and test procedures have changed. See [current requirements](../product-requirements.md).

# Isolated Tauri validation: measured results

> **Web direction supersedes desktop work — 2026-12-13.** Historical measurements from the canceled desktop experiment. These do not approve or reject web-browser performance.

Date: 2026-12-13. **Historical partial validation; Tauri adoption is canceled.** No full
migration, public release or official system requirement is established here.
The [plan](tauri-validation-plan.md) was the native acceptance baseline and is now retired. Existing
`frontend/`, `backend/`, root package manifests and legacy data were not changed.

## What was executed

The [isolated harness](../../experiments/tauri-validation/README.md) contains a
copied React PDF reader, bundled EmbedPDF/PDFium WASM/worker, typed Tauri commands,
Rust-owned SQLite, managed file imports, graphical geometry/notes, a simple
classical line detector, local audio and FTS5 experiments. It is diagnostic code,
not a production implementation of the PRD.

Rust was installed under `/tmp/sophia-cargo` and `/tmp/sophia-rustup`. Because sudo
required a password and Docker was inaccessible, 97 Ubuntu SDK packages were
downloaded/extracted into `/tmp/sophia-native/root`. This allowed native builds
without requiring the user to run an installation or changing system packages.
The [package list](../../experiments/tauri-validation/evidence/sdk-packages.txt)
is retained. This is contributor setup, never the reader installation flow.

### Environment and versions

| Item | Observed value / qualification |
| --- | --- |
| Host | Ubuntu 24.04.5 LTS x86_64; kernel 7.0.0-44-generic |
| Session | Wayland; separate GDK X11 backend runs used XWayland, not a real X11 login |
| CPU / RAM | Intel i5-12450H, 12 logical CPUs, 16,437,219,328 bytes RAM |
| Reference hardware | **Not matched** to agreed four-core/8 GB reference; SSD/GPU/power/scaling not certified |
| WebKitGTK / GTK | 2.52.6-0ubuntu0.24.04.2 / 3.24.41-4ubuntu1.3 |
| Rust | 1.100.1 (20ddd0171 2026-11-25) |
| Native libraries | Tauri 2.13.1; tauri-build 2.8.1; dialog 2.9.0; rusqlite 0.44.0; SQLite 3.55.0; image 0.25.10 |
| Frontend | React 19.2.7; Vite 8.1.0; EmbedPDF 2.14.4; Tauri API 2.13.0 / CLI 2.13.1 |
| Release package | `sophia-validation-not-production` 0.1.0 amd64, 7,164,010 bytes |

Lockfiles are inside the experiment. [Artifact identities](../../experiments/tauri-validation/evidence/artifacts.json)
record binary, DEB and lockfile hashes. The DEB's declared dependencies are
`libwebkit2gtk-4.1-0, libgtk-3-0`; their sufficiency has **not** been proven on a
clean machine. Runtime codec coverage is a separate gate.

### Fixtures

[Hashes and byte sizes](../../experiments/tauri-validation/evidence/fixtures.json)
identify the self-authored English and Arabic selectable-text PDFs, 20-page
image-only scan, 1,000-page 482,302,814-byte scan and earlier 991,265,655-byte stress
fixture. The large scan SHA-256 is
`396b3f160e47d1306b3cdb93bd29862d4685f9431ebf9d0844aa6ffe6f75cb13`.
These are synthetic repeated raster pages, not a real scanned-book corpus.
The ~991 MB fixture was generated but **not runtime-tested**. A ten-second PCM
WAV test tone is not a built-in classical recording or codec compatibility proof.

## Build and core verification

Commands below ran from `experiments/tauri-validation/`:

```sh
npm run build
./scripts/native-env.sh cargo fmt --manifest-path src-tauri/Cargo.toml --check
./scripts/native-env.sh cargo test --manifest-path src-tauri/Cargo.toml --all-features --locked
./scripts/native-env.sh cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets --all-features --locked -- -D warnings
./scripts/native-env.sh npm run tauri -- build --bundles deb
```

Frontend typecheck/build passed. Rust formatting, **9 tests** and strict all-target,
all-feature Clippy passed. The release binary and DEB were produced; package
metadata was inspected with `dpkg-deb --field`. The native audit reported **0
failures, 2 warnings**: no explicit release profile and the copied 3,094-line
PDFViewer. Keep the viewer recognizable for compatibility evaluation; do not
perform a large refactor merely to suppress that diagnostic. Vite reported chunk
size/icon-barrel warnings and a browser-externalized crypto import; native smoke
worked for the exercised paths, not every possible dependency path.

Tests cover valid/invalid region bounds, nonempty saved geometry, rollback of an
invalid edit, note geometry/quotation preservation across edit/delete, SQLite
reopen/schema version, English/Arabic FTS samples, corpus count, simple line bands,
pre-cancellation and detector input bounds. They do not prove migration recovery,
full anchor mapping, concurrent cancellation or native pointer selection.

## Native run evidence

The runner samples the live application descendant tree every second: Rust,
WebKit processes and worker-host processes, with PSS when readable. Workers are
threads inside those processes, not separately added memory. Timings for first
page are from a managed-book open request to the viewer image-load callback;
import-copy time is excluded. UI-to-IPC readiness starts from the UI clock and
is **not total application startup**. Peaks are sampled observations, not exact
allocation maxima. Summed CPU counters alone do not certify music overhead.

[Raw reports and summary](../../experiments/tauri-validation/evidence/summary.json)
retain successes, timeouts and process terminations. `finished: true` means the
probe sequence ended, not that every tested action succeeded. Early baselines
lack a binary hash and predate disposal/protocol changes; compare them as
exploratory observations, not a controlled benchmark of one isolated variable.

| Run | Outcome | First visible page | Peak / last sampled process-tree PSS |
| --- | --- | --- | --- |
| [Baseline Wayland](../../experiments/tauri-validation/evidence/baseline-wayland.json) | Small native sequence completed | English 298 ms; Arabic 84 ms; 20-page scan 134 ms | 495.2 / 456.3 MiB |
| [Baseline XWayland](../../experiments/tauri-validation/evidence/baseline-xwayland.json) | All three PDFs timed out; audio/IPC/search ran | No rendered-page events | 290.2 / 290.2 MiB |
| [Large IPC Wayland](../../experiments/tauri-validation/evidence/large-ipc-wayland.json) | 1,000-page scan rendered; budgets missed | **24.2 s**; raw IPC/Blob preparation 21.851 s | **4,107.1 / 3,637.3 MiB** |
| [Small protocol XWayland](../../experiments/tauri-validation/evidence/small-protocol-xwayland.json) | All three rendered with disposal/protocol variant | 327 / 333 / 301 ms | 463.1 / 358.6 MiB |
| [Small protocol Wayland](../../experiments/tauri-validation/evidence/small-protocol-wayland.json) | All three rendered with disposal/protocol variant | 304 / 309 / 292 ms | 523.5 / 383.5 MiB |
| [Large protocol attempt 1](../../experiments/tauri-validation/evidence/large-protocol-killed-1.json) | SIGKILL after 7.28 s; no page rendered | Not reached | 1,300.8 MiB before termination |
| [Large protocol attempt 2](../../experiments/tauri-validation/evidence/large-protocol-killed-2.json) | SIGKILL after 7.13 s; no page rendered | Not reached | 1,455.3 MiB before termination |

Last PSS is not a proven idle baseline or full memory recovery. The protocol runs
waited five seconds after explicit engine disposal; residual memory still needs
attribution and repeat/long-session testing. The original large run predated that
explicit cleanup. Do not label its short post-close sample a confirmed leak.

### Functional observations, with limits

- Bundled WASM and worker paths rendered small PDFs in the actual Linux webview.
  The Arabic fixture yielded 364 characters containing Arabic script; English
  yielded 393. This is extraction evidence, **not** pointer selection/copy,
  glyph-shaping accuracy, reading-direction behavior or visual-quality approval.
- The scan is image-only but extraction returned five nonsensical characters.
  Eligibility must assess usable text; `text.length > 0` is not sufficient.
- A raster rendered by PDFium at 900×1200 passed through native IPC into the Rust
  row-projection detector. One run found four bands in 6.775 ms native time / 10 ms
  round trip; the small XWayland variant took 7.487 ms / 12 ms. There is no measured
  precision/recall or scan-corpus accuracy. The harness is not the final simulated
  click-drag selection interaction.
- Programmatic highlights and notes round-tripped through Rust SQLite, including
  multiple detected regions. Visual overlay alignment across zoom, rotation and
  display scaling still needs native interaction checks.
- Offline local WAV playback advanced approximately 1.77–1.84 seconds while the
  media element reported playing. No network source is involved, but network-
  disabled clean-install tests, audible output and classical codecs remain open.
- Seeding 500 books, 5,000 highlights and 5,000 notes took about 63–71 ms in sample
  native runs. One Arabic FTS query returned the bounded 50 results in 6–7 ms.
  The repeated synthetic corpus/single query is not a search-quality or latency
  percentile benchmark. Arabic harakat/tatweel normalization is experimental;
  originals are preserved and broader matching/ranking policy remains undecided.

## Investigation: large-file transport and lifecycle

The raw command-response path materializes the full file in Rust, sends its bytes
to JavaScript, creates a Blob and lets the renderer fetch/buffer it again. The
existing thumbnail/extraction helper opens another document and historically
retains document/thumbnail caches. That combination is a plausible contributor
to the measured copies and retained memory, not proof of each allocation's cause.

Installed EmbedPDF 2.14.4 source at
`node_modules/@embedpdf/engines/dist/pdf-engine-D9v0RfKe.js:310` calls
`response.arrayBuffer()` in `openDocumentUrl` before `openDocumentBuffer`.
An internal protocol avoids the command-response transport but still buffers the
entire response; no streaming/range-loading claim follows from having a URL.
The protocol experiment also added explicit helper disposal, so the small-run
improvement does not identify one proven root cause for the XWayland timeout.

Both large protocol runs were killed. Kernel and systemd-oomd journal inspection
did not establish the killer or an OOM attribution. A later host snapshot had
roughly 6.3 GB available RAM and nearly full 4 GB swap; this is context, not a
measurement of conditions at the termination instant. Do not infer a WebKit crash,
a GPU fault, an OOM cause or Tauri incompatibility from SIGKILL alone.

Next experiment: isolate one renderer/document at a time, attribute copies and
worker/document lifetime, and evaluate a genuinely bounded renderer data path.
Repeat on the same hashed fixture and record cold/warm conditions. If the
existing renderer cannot satisfy essential reading requirements in Tauri after
bounded investigation, evaluate Electron using the same corpus and budgets.
**Budgets remain unchanged.**

## Gate status

| Required gate | Status |
| --- | --- |
| Native React ↔ Rust IPC and Rust SQLite | Smoke demonstrated; production security/migrations incomplete |
| WASM/workers, small PDFs, simple annotation persistence | Smoke demonstrated; native quality/gesture checks incomplete |
| Large scanned PDF quality, opening time and memory | **Blocked by observed performance/termination failures** |
| Arabic/English selection, direction, shared/reflow anchors | Extraction only; not validated |
| Native file dialog and permissions / hostile imports | Wired, not interactively/security validated |
| Classical collection, codecs, sustained concurrent music | Test tone only; not validated |
| Reference hardware, startup/idle/music CPU/frame budgets | Not measured under accepted protocol |
| Repeated open/close, cancellation during work, minimized load | Not validated; pre-cancel unit test is insufficient |
| Four-to-five-hour reading and memory behavior | Not run; first resolve broken large-file loading |
| Clean packaged install and launch, no development tools | DEB built/inspected only; clean host unavailable in this environment |
| Wayland and real X11 release installation | Wayland smoke / XWayland retest only; real X11 still required |
| Backup/restore and data-preserving upgrades | Not implemented/validated by this diagnostic harness |

**Historical conclusion before cancellation (not current guidance):** keep Tauri/Rust preferred but conditional. SQLite's
Rust-only ownership remains accepted for that path; rusqlite, detector placement,
FTS policy and file transport remain experimental. Phase 3 cannot honestly yield
a final runtime approval until essential gates close. The [architecture](../architecture.md)
and [roadmap](../roadmap.md) describe proposed boundaries and the work to close
those gates. Full production migration remains gated.
