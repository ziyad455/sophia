> Historical measurements only. Product scope and test procedures have changed. See [current requirements](../product-requirements.md).

# Browser-local implementation checkpoint

The active frontend opens directly to the Library. Browser storage replaces the
credentialed API paths for file import, preferences, reading position, annotations
and music. The legacy server source and database are retained while release
verification continues.

The existing reader handles Original PDF and extracts eligible Reflowed Text from
the open PDF document. Features include bookmarks, recent books, Library search,
Markdown notes export, manual graphical regions, scan-line selection, editable
cross-page highlights, note preservation, local music and portable backup with
whole-library replacement. A stale tab is prompted by a storage error to reload
after a library replacement. Service worker updates use the browser's waiting
lifecycle to avoid replacing an active app session.

Chrome checks used a disposable profile and the built frontend served on
localhost. A selectable PDF imported and rendered, a bookmark saved, text
reflowed, and the book reopened after network disabling. The cached classical
recording returned the requested audio range and played offline. Firefox 155.0.1 imported
and rendered the Arabic fixture in the built reader. A scanned PDF supported manual and
line-based highlighting, reload, and reopening with its highlights after a
downloaded library backup was restored. Saving an attached note and deleting its
highlight preserved the note as an independent record. Library Search found the
detached note and opened its passage.

The 482,302,814-byte fixture took roughly 1.9 seconds including import and first
visible page. Sampled whole-browser peak PSS was 1,399 MiB. The built engine
transferred the document buffer and detached the sender's bytes. The estimate
comes from a short run on the existing development host. The 1 GiB reading
budget, reference hardware and extended reading sessions still need verification.
The transfer is a scoped build transform for the pinned EmbedPDF loader. Review
the transform when updating EmbedPDF and retest encrypted PDF retries.

Remaining release checks include full Firefox coverage and Safari/Edge behavior, crash and
full-quota recovery, multi-tab and service worker upgrades using different app
versions, larger archive output, missing-script font fallback, and careful
Arabic/English selection and mixed-layout verification. Existing browser
feasibility evidence is available in the [validation results](web-validation-results.md).

## Review and retest on 2026-12-15

Baseline `2d7111c` (HEAD), working changes and new files. The two review axes
below cover the active web product. The historical desktop experiment remains
frozen. Its generated large fixture was read as test input. Earlier observations
above describe the earlier build.

### Standards

| Finding | Evidence and disposition |
| --- | --- |
| Music settings could erase playlists | `docs/architecture.md` requires coordinated writers. `MusicPlayer.tsx` now applies user changes to current records inside transactions. Tested failed initialization and a second tab changing volume. |
| Deletes ignored newer revisions | The same consistency rule applies to notes and highlights. Both deletes now check the displayed revision inside the transaction. Chrome rejected stale deletes and displayed conflict messages. |
| Restore admitted invalid data | The validation plan requires checks before activation. `validate-backup.ts` checks routable IDs, dates, settings, bookmarks, track references and geometry. Save and restore share region bounds checks. |
| Managed copies lacked checks | The storage plan requires staged verification. Imports check file size after writing. PDFs need header and trailer markers. Restore hashes the staged bytes. Envelope checks cannot establish PDF decodability or recover malformed PDFs. |
| Archive and search work ran on the UI thread | The worker requirement now covers archive parsing, serialization, media staging and hashing, plus query record preparation. Cancellation works during preparation. Atomic activation runs to completion. IDB snapshot and activation still incur main-thread work. |
| Offline readiness used controller presence | The service worker checks its active cache inventory. Removing a recording clears the ready indication on reload. This check cannot detect byte corruption inside an existing cache entry. |
| Incomplete production measurement context | The verification strategy calls for browser versions, storage, fixture, method and workload. The fresh run below supplies these separately from the older numbers. |

Three maintainability observations were also raised. Shared media import now owns
rollback for books and recordings. Search shares a result type. Bookmarks moved
out of ReaderPage, which still holds the graphical editor controls.

### Spec

| PRD requirement | Review result |
| --- | --- |
| REQ-18, REQ-30 | Invalid graphical bounds and unusable book IDs could reach activation. Added validation and negative tests. |
| REQ-34 | A failed music read or second tab could replace playlists. Removed initialization writes and tested both cases. |
| REQ-09 | Inference could override a manual correction. The reader checks for manual input before applying suggestions and can sample three pages before reflow. Both scripts exercised. |
| REQ-23 | Bookmark jumps targeted the hidden PDF in Reading Mode. They now use the active mode's navigation. Reopening with a bookmark was tested. A multi-page reflow jump still needs direct coverage. |
| REQ-21 | Note results could navigate without showing the note. The detail panel opens on the target ID. Chrome exercised an attached note. |
| REQ-13 | Existing text marks lacked recoloring. The action menu now updates color without changing identity. Chrome exercised this shared menu on a graphical mark. |
| REQ-25 | Offline status could be false. The Library now checks cache inventory and shows estimated storage and persistence information. |
| REQ-10, REQ-16 | The mounted PDF no longer fires a fresh load event on return from reflow. Restore the target on mode changes and use saved region coordinates or the source text block when available. Exact cross-mode placement on complex pages remains a manual check. |

No clear scope expansion was identified.

### Runtime evidence

Ubuntu 24.04.5 LTS, development host with 16 GB class RAM, headless disposable
profiles on `http://127.0.0.1:4197`. Built cache `sophia-app-d1cfbae01b52fc78`.
Chrome 159.0.8154.58 reported an initial estimated quota of 10,750,399,730 bytes.
Firefox 155.0.1 reported 10,737,418,240 bytes. Both returned false for persistent
storage after import. Each run started with a new profile and waited for initial
service worker control. OS file caches were uncontrolled.

- Chrome exercised personal audio across navigation, two-tab playlist changes,
  simulated settings read failure, scan rectangles, multi-line snapping,
  recoloring, notes, bookmark reload, stale note and highlight deletes, Markdown
  download, Arabic search, cancellation, corrupt media rejection, replacement,
  undo and stale generation rejection. The reader reloaded with the page network
  disabled and built-in audio advanced with byte range support. Arabic and English
  reflow opened. Chrome's quota override rejected a scan without adding a book.
- Firefox exercised Arabic PDF import, rendering, inferred RTL, reflow and adding a
  bookmark via WebDriver BiDi in a separate run. The Chrome harness
  does not cover Firefox.
- The large run downloaded a backup, restored the file and reopened the book.
  Browser storage usage reached 980,267,894 bytes including the prior library for
  undo. Repeated replacements may retain unreferenced media. Validate space
  reclamation before assuming that repeated restores fit.

| Chrome large scan, MiB | Library | Sampled peak through reading | Reading with music | Four seconds after closing |
| --- | ---: | ---: | ---: | ---: |
| Before worker buffer release | 292 | 1442 | 1415 | 429 |
| Final run | 297 | 984 | 954 | 429 |

The first page took 2,353 ms before and 2,012 ms in the final run, measured from
the import button through the first page element and cleared render indicator.
This includes the managed copy. It does not isolate sharp render or warm reopen.
The test samples Linux process-tree PSS every 250 ms, omitting samples with missing
process data. Reading is a single sample eight seconds after audio advances.
The initial worker transfer still left a full input buffer after the copy into
PDFium WASM. Releasing the URL loader's transferred buffer after that copy reduced
observed reading memory by 461 MiB. The scoped EmbedPDF transform depends on the
pinned build and feature-detects ArrayBuffer transfer. The reader also retains
its worker until document teardown finishes. The large run no longer reports
the earlier unhandled worker cancellation. The post-close sample remains above
baseline. These short checks cannot establish long-session stability.

### Reproduction

Run `npm test` and `npm run build` at the repository root. Start
`npm --prefix frontend run preview -- --host 127.0.0.1 --port 4197 --strictPort`.
In another terminal run `npm --prefix frontend run test:browser` and
`npm --prefix frontend run test:browser -- --large`. The harness uses Linux
Chrome, the validation CDP helper and local generated fixtures. Allow several GB
of temporary disk for the large case. The browser tests use disposable profiles.

| Input | SHA-256 |
| --- | --- |
| arabic.pdf | ff6b49da907219d73d4a422f051ac02637f48017260facaf55b71ca13cec2e81 |
| english.pdf | 6f48e0bd9446d6c47ab5eb6c4212bff43f8eaaf375cddd8f59a652751dd8aabc |
| scanned.pdf | e5e0e821e20cf8ce57ab9e6c27be3867f8e1365c25980eaf9a59534d037d2f16 |
| tone.wav | e18889d39acb80e6e335893f60e0a7bfefd006a8c561ba706514389aa39b9fc0 |
| large-scanned.pdf (482,302,814 bytes) | 396b3f160e47d1306b3cdb93bd29862d4685f9431ebf9d0844aa6ffe6f75cb13 |

The full release matrix remains open, including real version upgrades, interrupted
writes and power loss, large populated libraries, 4–5-hour reading, reference
hardware, Safari and Edge, full Firefox coverage and detailed bilingual text
selection and rotation checks. Neither the legacy server nor PostgreSQL was used.
