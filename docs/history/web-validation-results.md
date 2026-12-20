> Historical measurements only. Product scope and test procedures have changed. See [current requirements](../product-requirements.md).

# Browser-local architecture validation — measured results

2026-12-13. **Initial validation executed; final adoption remains conditional.
No production implementation is approved or started.** Express/PostgreSQL, existing
frontend/backend source and root dependencies remain untouched. The user approved
an isolated diagnostic harness, not product migration or feature implementation.

## Scope and evidence

[Harness instructions](../../experiments/web-validation/README.md),
[run summary](../../experiments/web-validation/evidence/summary.json),
[source identity](../../experiments/web-validation/evidence/source-baseline.json),
[current harness identities](../../experiments/web-validation/evidence/harness-identities.json)
and [fixture hashes](../../experiments/web-validation/evidence/fixtures.json)
make the observations reviewable. The real PDFViewer source is copied byte-for-byte;
its SHA-256 is `b1d3063f2beb8f930f77cdf3b5f8d5477607f674ea6c216cb10c662b20329fd2`.
Only the copied helper's WASM import and diagnostic disposal seam differ. No
changes were copied back to Sophia.

The probe uses native IndexedDB/OPFS/Worker/Service Worker APIs without selecting
a production persistence wrapper. It creates a disposable diagnostic schema,
framed archive and synthetic records. It is not a second production reader,
account-removal implementation, graphical editor, search index or music product.
Application components outside the copied viewer are not certified by these tests.

### Environment

| Item | Observed value / qualification |
| --- | --- |
| Host | Ubuntu 24.04.5 LTS x86_64, kernel 7.0.0-44-generic |
| CPU / RAM | Intel i5-12450H, 12 logical CPUs; 16,437,219,328 bytes RAM |
| Reference match | **Not** the four-core/8 GB reference; GPU/power/scaling and cache state not certified |
| Browsers | Chrome 159.0.8154.58 headless; installed Firefox 155.0.1 headless via Snap/WebDriver BiDi |
| Dependencies | Existing frontend lockfile; React 19.2.7, Vite 8.1.0, EmbedPDF 2.14.4 |
| Origins | Dedicated loopback ports 17420/17421; Firefox uses/stops 17422 for its origin-offline test |
| Profiles / data | New profiles, origin storage and synthetic files under the experiment; no personal browser profile |
| Security context | Browser localhost secure-context exception; public HTTPS/CSP deployment not validated |
| Storage estimates | Approximately 10 GiB initially in the tested fresh profiles; not a universal quota or capacity promise |

Frontend diagnostic typecheck/build passed. Browser test drivers and public
scripts passed Node syntax checks. The independent test package installed from
the npm cache; no root/frontend/backend dependency installation or system changes
were needed. [Build output](../../experiments/web-validation/evidence/build.txt)
retains existing large-chunk/icon-barrel/crypto-externalization warnings. Browser
rendering worked in exercised paths; that does not prove every dependency path.

## Large PDF loading and memory

The reference scan is 1,000 pages, **482,302,814 bytes**, SHA-256
`396b3f160e47d1306b3cdb93bd29862d4685f9431ebf9d0844aa6ffe6f75cb13`.
It is a synthetic raster fixture, not a representative real-book collection.
A separate 991,265,655-byte fixture provides the ~1 GB stress case.

Chrome samples the entire private browser process tree every 500 ms, including
renderer/GPU/utility/worker-host processes, using summed PSS where readable.
Node automation and the static fixture server are measurement infrastructure,
not part of the proposed browser runtime. Worker threads are not double-counted.
Timings cover book-open request to first image-render callback, exclude import,
and do not certify final sharpness or selection accuracy. Reading samples below
last only a few seconds; they are not a 4–5-hour or settled-state certification.

| Chrome source / experiment | First visible page | Sampled peak PSS | Last short post-disposal PSS |
| --- | --- | --- | --- |
| [Direct HTTP URL](../../experiments/web-validation/evidence/runs/chrome-http-1797178114203.json) | 1,511.5 ms | 2,284.3 MiB | 813.6 MiB |
| [Managed OPFS File/Blob URL](../../experiments/web-validation/evidence/runs/chrome-opfs-1797178310491.json) | 1,320.7 ms | 2,298.0 MiB | 836.9 MiB |
| [HTTP response → Blob URL](../../experiments/web-validation/evidence/runs/chrome-blob-1797178346455.json) | 2,104.2 ms | 2,303.6 MiB | 853.1 MiB |
| [Viewer + one helper document](../../experiments/web-validation/evidence/runs/chrome-duplicate-1797178652605.json) | 1,419.7 ms before helper | 3,161.4 MiB after helper | 841.7 MiB |
| [~1 GB stress URL](../../experiments/web-validation/evidence/runs/chrome-http-1797178789431.json) | 3,266.1 ms | 4,235.3 MiB observed before stop | Not certified |

The stress run crossed a **test-only 4,096 MiB stop threshold** and its browser
was deliberately closed. Later automation timed out against the closed target.
It is an incomplete stress test, not an unexplained browser crash or a product
file-size/memory limit. The threshold did not change the accepted engineering budget.

The [Firefox large sequence](../../experiments/web-validation/evidence/runs/firefox-1797178828854.json)
rendered the same managed scan in **1,190 ms**, with whole-sequence sampled peak
PSS **2,128.3 MiB**. That peak covers import/reading/archive operations and is not
an isolated steady-reading metric. Earlier Firefox large results were similar;
no reference-hardware or Safari/Edge equivalence is inferred.

The loaded Chrome harness baseline was roughly 304–311 MiB. Short reading samples
remained around 2,294 MiB, above the provisional 1 GiB reading budget. Merely
unmounting the viewer left about 2,277–2,303 MiB in corresponding runs. Explicitly
destroying the shared engine/worker reduced this substantially, but did not prove
full return to baseline. Do not label short residual samples a confirmed leak or
silently substitute JS heap for process memory. An optional debugger/forced-GC
experiment stalled and was interrupted; it supplies **no successful heap/GC
allocation attribution**.

### Root-cause findings

```mermaid
flowchart LR
  Source[HTTP URL or OPFS File / Blob URL] --> Fetch[SDK fetch + full response.arrayBuffer]
  Fetch --> Clone[RemoteExecutor postMessage: structured clone, no transfer]
  Clone --> Copy[Allocate full file in PDFium WASM and copy bytes]
  Copy --> Doc[Shared engine document / rendering caches]
  Helper[Thumbnail / extraction helper] -->|Opens additional document| Doc
  Doc --> Life[Lifetime must explicitly close / dispose owned resources]
```

**Verified in installed source:**

- `@embedpdf/engines/dist/pdf-engine-D9v0RfKe.js:310` buffers the whole response;
  the tested URL path does not become range loading just because its mode is auto.
  The fixture server supports ranges, but the tested full-file reader requests
  do not establish progressive/range consumption.
- `direct-engine-C8xTbxym.js` allocates file-length WASM memory, copies bytes with
  `HEAPU8.set`, and calls `FPDF_LoadMemDocument`. At least a full JS response and
  a full WASM file allocation exist in this path. Exact ownership of every extra
  MiB was not established by the failed debugger experiment.
- The existing helper caches document promises/thumbnail URLs without bounded
  eviction. The viewer loader closes previous documents after a replacement
  opens, but its unmount cleanup cancels callbacks/timers without explicitly
  closing the current document or destroying the shared engine.
- Opening the same source through the helper while the viewer is open increased
  sampled peak from approximately 2.25 GiB to 3.09 GiB. Shared engine ownership
  and extra document lifetime are material, measured issues.

The actual factory in `lib/pdfium/web/worker-engine.js` returns a main-thread
PdfEngine backed by RemoteExecutor. Its URL loader fetches the full buffer, then
RemoteExecutor sends openDocumentBuffer without a transfer list. This is the
active factory path, distinct from the separately exported legacy WebWorkerEngine.
The [instrumented browser trace](../../experiments/web-validation/evidence/runs/chrome-http-1797179667467.json)
recorded **482,302,814 bytes before and after postMessage, transferCount 0**.
The sender buffer was not detached; the worker receives a structured clone before
the direct executor makes its WASM copy. Thus three full-file representations
are involved at this boundary, in addition to heap growth/render caches/browser
overhead. Their exact physical PSS contribution still requires allocation profiling.

The worker source also configures CDN font fallback unless overridden. These
fixtures do not validate missing/unembedded-font fallback offline; bundle or
otherwise validate the required fonts before promising that case for Arabic or
English. No fallback configuration was changed in the product.

### Controlled transfer-list experiment — harness only

An opt-in test hook changed only the document-buffer postMessage call to transfer
its ArrayBuffer. It did not modify the SDK or production source. On the same
managed 482 MB scan, [the variant](../../experiments/web-validation/evidence/runs/chrome-transfer-1797179762434.json)
rendered its first page in **930 ms**, with sampled peak **1,388.3 MiB** versus
2,298.0 MiB in the unmodified OPFS case. Its trace showed 482,302,814 bytes before
send, **0 bytes after**, and **transferCount 1**. Last short post-engine-disposal
PSS was **381.7 MiB**, substantially nearer the ~312 MiB harness baseline.

The [same opt-in variant on the 991,265,655-byte stress file](../../experiments/web-validation/evidence/runs/chrome-transfer-1797179861393.json)
completed without the 4 GiB diagnostic intervention: first page **1,630.8 ms**,
sampled peak **2,363.2 MiB**, and last short post-disposal sample **400.0 MiB**.
This is still a short diagnostic, not a sustained stress/reading-budget pass.

This supports buffer cloning/ownership as a material contributor; it does not
assign every allocation or prove a percentage improvement across repeated runs.
The short reading sample remained above the 1 GiB budget. The hook is a diagnostic
monkeypatch, **not a production implementation or approved fix**. A real change
needs an explicit ownership contract and regression coverage, including encrypted
PDF/password retries, cancellation, reopening and concurrent documents. No budget
was revised and no dependency/renderer replacement was selected.

**Conclusion:** the large memory issue exists in browsers and is not solely a
Rust/Tauri problem. Browser first paint is much faster than the historical 24.2 s
native run, which separately measured 21.851 s preparing raw IPC/Blob data. Browser
and native runtimes/harnesses differ, so that comparison does not isolate every
cause of the native delay. OPFS alone did not materially reduce reader memory.
Preserve EmbedPDF/PDFium while investigating bounded loading and explicit lifetime;
no production fix, dependency replacement or budget revision was applied.

## Storage, integrity, tabs and offline behavior

The [foreground Chrome sequence](../../experiments/web-validation/evidence/runs/chrome-storage-1797178286853.json)
and [Firefox sequence](../../experiments/web-validation/evidence/runs/firefox-1797178565974.json)
provide actual API evidence:

| Check | Observed outcome / limit |
| --- | --- |
| Persistence | Chrome returned false. Firefox request remained unresolved after the bounded two-second wait. Neither profile was assumed persistent; future initialization must not wait indefinitely on a grant/prompt. Long-term eviction/private-mode/device-loss behavior is not proven. |
| Managed media | English/Arabic PDFs, 20-page scan and PCM tone copied into OPFS, with IndexedDB registration. A staged interrupted import was rejected. Full malformed-PDF/security/import UX is not implemented. |
| Metadata rollback | Aborted transaction left original protected note and no partial highlight. Generic test records, not full production note/geometry validation. |
| Two tabs | Two simultaneous revision-1 edits produced one success and one rejected stale edit, through an IndexedDB readwrite transaction. Full production editors, worker ownership and generation/migration coordination remain untested. |
| Scale | Seeded 500 extra metadata books, 5,000 notes and 5,000 highlights; totals included initial fixtures/protected note. Chrome seed ~240–259 ms; simple bounded Arabic/English getAll/filter queries ~22–24 ms; Firefox ~25 ms. This is not a chosen index, Arabic normalization/ranking test or 500 distinct PDF assets. |
| Worker access/cancel | OPFS synchronous access worked in a dedicated worker. Terminating a synthetic expensive worker succeeded. Cooperative image-processing cancellation and concurrent reading responsiveness were not validated. |
| Full quota | Browser-enforced DevTools quota override produced a genuine QuotaExceededError during OPFS writing; the probe aborted/cleaned staging and existing records remained usable. This is not a physical disk-full/power-loss test or proof of final user-facing recovery UX. |
| Offline Chrome | Cached harness reloaded with CDP network offline; stored English PDF rendered in 221.1 ms; local tone advanced 1.56855 s while playing. |
| Offline Firefox | Dedicated static origin stopped; uncached request failed; cached app reloaded, PDF rendered in ~201–204 ms and tone advanced ~1.47–1.63 s. External Internet was not globally disabled. |
| Schema upgrade | A held connection blocked versionchange until closed; version 2 then opened. Does not certify real product-schema migrations or crash durability. |
| SW update | v2 waited while v1 controlled clients; explicit activation preserved records. Both versions use the same harness assets; mixed real application versions/unsaved editors/rollback are still required. |

### Background-tab failure and corrected test

Early multi-tab checks left the reader tab hidden. Chrome reported a load timeout;
Firefox first-page callbacks took 4–47 seconds. Foregrounding the reader changed
small-page results to approximately 200–221 ms, including offline rendering.
The existing loader schedules its open call with requestAnimationFrame, which
browsers can pause/throttle when hidden. [MDN scheduling behavior](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame).

Preserve the failed runs; do not treat them as OPFS/SW incompatibility. Hidden-tab
loading and fixed wall-clock timeout policy remain real behavior to address with
approval. Initial offline audio in the hidden-tab test also stayed at zero; the
foreground user-gesture test advanced normally. Audible output and sustained
background/closed-tab playback are not certified.

## Large portable archive and restoration

The [Chrome large archive sequence](../../experiments/web-validation/evidence/runs/chrome-large-archive-1797178554369.json)
created **482,654,175 bytes** from the large PDF, PCM audio and saved metadata/note.
Export took **2,404.9 ms**, cross-origin restore **1,867.8 ms**, and sampled whole
browser peak across that sequence was **460.7 MiB** (including import). A real file
was downloaded outside browser origin storage. Its SHA-256 is
`118a74db8716a5b43d901f783ab8ff4c653e3e410e21103119f6778d1859dd35`.
Restore verified per-MiB checksums and registered the new generation/records.

Firefox exported/downloaded **485,014,126 bytes** including the large PDF, three
small PDFs and audio and the synthetic scale records. The corrected run waited
for exact download byte completion, then restored on another origin in **4,359 ms**.
An earlier driver used Firefox's zero-byte placeholder too early; that failed run
is a harness synchronization error, not evidence Firefox cannot download archives.
The final [Chrome-to-Firefox interchange](../../experiments/web-validation/evidence/runs/firefox-1797178990730.json)
restored the actual Chrome-downloaded 482 MB archive in a new Firefox profile,
verifying file checksums and recovering two file records and the protected note.
Firefox did not expose showSaveFilePicker; ordinary download/file input was used.

The framed format is **diagnostic**, not an adopted release archive. It demonstrates
large incremental browser read/write/download and cross-browser transport without
buffering the entire archive in JS. It does not validate all production backup
requirements: concurrent consistent snapshots, all music/preferences schema,
post-activation rollback, quota failure during restore, hostile archives and
version compatibility remain open. The retained old-generation pointer alone
does not preserve the old metadata versions, and the probe is not a complete
recovery implementation. Only failure before activation and retained active
metadata/file generation were exercised. Reopened product navigation through a
restored generation is not validated by record counts alone.

## Failures retained and current gate

Raw reports retain the fixture-server 404, incorrect-context DevTools quota error,
Firefox evaluation/session/permission synchronization issues, hidden-tab timeout,
premature Firefox download read, interrupted debugger experiment and explicit
stress stop. Script sequence completion is not a blanket pass; inspect each
check's values/errors. Current drivers correct harness mistakes without hiding
earlier evidence. Public scripts and browser API behavior are not product feature
implementations.

| Gate | Current status |
| --- | --- |
| Browser-local API and offline feasibility | Positive Chrome/Firefox evidence; final durability/support not approved |
| Large PDF latency | Positive single-run first paint; full quality/reference hardware still unverified |
| Large PDF memory / disposal | **Observed blocker** under current loading/lifetime path; do not approve budgets |
| Complete portable backup feasibility | Positive large download/checksum/cross-origin/cross-browser diagnostics; production format/snapshot/recovery still open |
| Storage denied/full and data consistency | Primitive denial/quota/rollback/revision tests demonstrated; crash/private-mode/eviction and physical full disk unverified |
| Safe updates / multi-tab product behavior | SW waiting and versionchange mechanisms only; real version migrations/unsaved editing not validated |
| Browser coverage | Linux Chrome/Firefox tested; Safari/macOS, Edge and mobile/tablet unverified |
| Arabic/English selection, annotations, reflow | Rendering fixtures only; visual/gesture/anchor quality and complete preserved features not certified |
| Classical music / playlists / long sessions | PCM tone only; collection/codec/playlist/product behavior, 60-second CPU, concurrent sessions and 4–5 hours not run |
| Production security / distribution | HTTPS headers/CSP, optional installation, private-mode UX, origin moves and full app journey unverified |

**Recommendation:** retain the user-approved browser-local validation direction,
but do not finalize adoption or remove Express/PostgreSQL. Next validation should
isolate bounded PDF loading/document lifetime, then production-grade backup/recovery
and update/tab protocols in test scaffolding. Extended/reference-machine tests
must follow once the known memory/lifetime issue is understood. Any production
implementation or feature migration still needs the user's explicit approval.
