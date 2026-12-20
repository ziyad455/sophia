# Reader verification

Use disposable profiles only. From the repository root run

```sh
npm test
npm run lint
npm run build
npm --prefix frontend run preview -- --host 127.0.0.1 --port 4197 --strictPort
```

With the preview running, use another terminal for the Linux Chrome suite.

```sh
npm --prefix frontend run test:browser
SOPHIA_LARGE_PDF=/absolute/path/to/generated-large-scan.pdf npm --prefix frontend run test:browser -- --large
```

The second command is optional and needs a large synthetic PDF and room for
multiple copies. Never run the destructive restore scenario against a personal
profile. Record browser, OS, origin, fixtures, readiness, quota, persistence,
timing criteria and process-tree memory. Test offline after preparation. Separate
short smoke results from long-session and release evidence. Track remaining
checks in the [roadmap](../roadmap.md).

## Bookshelf check on 2026-12-20

Ubuntu 24.04.5 LTS, headless Chrome 159.0.8154.58, production preview at
`http://127.0.0.1:4197`. Disposable profiles started empty, then used a
prepared service worker. The large-file run reported 10,744,385,488 bytes of
initial quota and no persistence grant.

- English and Arabic PDFs, a scan and a mixed document passed the browser
  checks. These covered native selection, scan restrictions, bookmarks,
  conflict handling, search, export, restore, undo and redo, quota failure,
  missing cache detection and legacy backup compatibility.
- Verified shelf images after clearing the thumbnail directory offline, a
  source-color sample in all moods, the 375 px layout, editing, cancelling
  deletion and deleting only the selected test book. Checked screenshots at
  1440 × 1050 and 375 × 812.
- One 482,302,814-byte generated scan reached the first page indicator in
  1,900 ms from import submission. Chrome process-tree proportional memory
  from Linux smaps_rollup sampled every 250 ms was 287 MiB before import,
  1,058 MiB peak through the initial reading sample, 914 MiB after eight
  seconds and 394 MiB four seconds after returning to the shelf. Cover,
  backup, restore and reopen passed. This short run does not establish
  long-session stability or cross-browser performance.

| Fixture | SHA-256 |
| --- | --- |
| arabic.pdf | ff6b49da907219d73d4a422f051ac02637f48017260facaf55b71ca13cec2e81 |
| english.pdf | 6f48e0bd9446d6c47ab5eb6c4212bff43f8eaaf375cddd8f59a652751dd8aabc |
| scanned.pdf | e5e0e821e20cf8ce57ab9e6c27be3867f8e1365c25980eaf9a59534d037d2f16 |
| large-scanned.pdf | 396b3f160e47d1306b3cdb93bd29862d4685f9431ebf9d0844aa6ffe6f75cb13 |

## Original PDF resolution regression

Run `npm --prefix frontend run test:browser -- --quality` against the preview.
The suite checks all seven fixed zoom levels from 50% through 200% with
selectable Arabic, selectable English and scanned Arabic. It switches DPR at
fixed zoom, checks the PNG dimensions against CSS dimensions, verifies every
saved highlight rectangle within 0.1 CSS pixel and checks that detail images
leave the DOM on scroll. It checks all three moods at 100%. Set
`SOPHIA_SCREENSHOTS` to an existing temporary directory to capture the views.

In Chrome 159.0.8154.58 on Ubuntu 24.04.5, the prior viewer kept a 768 px tile
over 1,536 device pixels after a DPR 1 to 2 change at 200%. Zooming again
regenerated the tiles. At 100%, a 595 px raster was squeezed to 592.95 CSS px
on a 594.95 px page. The fallback image also had an explicit 0.35 px blur.
The PDFium worker supplies image blobs, with no page canvas in the DOM.
The reading mood filters apply pointwise color matrices. Comparing screenshots
with the filter enabled and disabled isolated the density and sizing issues.

The revision uses lossless tiles on a 512 CSS pixel grid with 4 px overlap.
The density follows the screen with optional 2× supersampling, a 3× ceiling
and an approximate 12 megapixel viewport allowance. Edge tiles, previews and
compositor buffers are additional. A full-fetch file of 256 MiB or more skips
optional supersampling. This threshold is a conservative tuning decision.
Source scans cannot supply new detail beyond their embedded resolution.

The same 1,000-page, 482,302,814-byte scan and disposable-profile setup above
gave the following short-run results at 1440 × 1050, DPR 1, with persistence
ungranted and reported initial quota 10,744,392,914 bytes. Times start at import
submission. Memory is summed Chrome process-tree PSS sampled every 250 ms.
The lower-right tile check waits for decoded image coverage at the visible
corner. It is a proxy for detail availability, not a complete paint trace.

| Sampling policy | First page (ms) | Lower-right tile (ms) | Baseline (MiB) | Peak through reading sample (MiB) | Reading after 8 s (MiB) | 4 s after closing (MiB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Extra 2×, run 1 | 2169 | 2344 | 288 | 1256 | 1108 | 515 |
| Extra 2×, run 2 | 2263 | 2430 | 298 | 1319 | 1117 | 525 |
| Native for large files, run 1 | 2156 | 2241 | 292 | 1525 | 940 | 414 |
| Native for large files, run 2 | 2186 | 2269 | 298 | 1173 | 949 | 423 |

Both tuned runs were within the provisional steady reading budget. Startup
peaks varied considerably. More runs and a longer session are needed before
claiming an improvement in peak memory or long-term stability.
