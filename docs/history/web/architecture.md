# Sophia architecture

One static React and TypeScript application owns the reading experience. The
browser provides persistence and background workers. A static host delivers
the built files. Reader data stays on the device.

```mermaid
flowchart TD
  Host[Static HTTPS origin] --> SW[Service worker and versioned asset cache]
  SW --> UI[Library and reader]
  UI --> Viewer[EmbedPDF and PDFium worker]
  UI --> Local[Local library operations]
  Local <--> DB[(IndexedDB records)]
  Local <--> Files[(OPFS managed files)]
  UI --> Search[Search worker]
  Search --> DB
  Local <--> Archive[Backup worker]
  Archive <--> Files
  Archive <--> Portable[Portable .sophia file]
```

## Reader

`frontend/src/pages/ReaderPage.tsx` composes the existing reader. The viewer opens
a local PDF Blob and renders pages independently of extraction. The PDFium
worker supplies text and selection rectangles. The original PDF is the only
reading surface. Opening a book requires no whole-document text extraction.
New highlights store PDF page coordinates. Older annotations with only text
offsets retain their quotations and notes and navigate to the saved page. Notes can refer to a selection, highlight, page or book.
Image pixels never generate a text selection. A document may have both kinds
of pages. Saved notes survive highlight deletion in a single transaction.

Keep the scoped URL-buffer transfer for pinned EmbedPDF 2.14.4. The worker
releases its owned buffer after copying into PDFium where supported. The
document manager holds the worker until closing completes. Recheck ownership
and encrypted document handling when upgrading the engine.

## Bookshelf

The library and Continue Reading share the same cover component. On opening
a book, the viewer passes its open PDFium document to the cover renderer.
Missing thumbnails on the shelf use a serial queue that opens and closes
one PDF at a time. The first page is rendered without reading filters at up
to 440 × 660 pixels, requesting WebP. The local OPFS cache
`sophia-covers-v1` is keyed by the managed file ID. Restore assigns fresh IDs,
so cached pages cannot stand in for a different restored file. Cache writes
are optional. Corrupt images trigger one regeneration attempt.

Deleting a book removes metadata, bookmarks, notes and highlights in a single
IndexedDB transaction after confirmation. Cleanup checks references in both
active and recovery records before removing managed files. File cleanup is
best effort. A storage failure can leave an unused copy.

## Local library

`src/local/library.ts` opens `sophia-library` version 1. Books, notes, highlights,
settings and bookmarks are indexed by ID. Existing IDs, including the historical
field `userBookId`, identify local books. OPFS directory `sophia-media` contains
managed files. Import checks the PDF header and trailer, writes a unique copy,
checks its size and then publishes metadata. Failed metadata writes trigger
file cleanup. PDFium determines whether the file can actually render.

`src/local/backup.ts` snapshots all stores consistently. The archive worker
encodes version 1 metadata and SHA-256 checksums per MiB. Restore stages new
file IDs, verifies the stored bytes, then atomically swaps records and saves
the previous snapshot for undo. Generation checks reject stale writers after
replacement. Undo and redo swap the two snapshots inside one transaction,
including changes made by other tabs. A new restore replaces the recovery copy. Browser cleanup or eviction can
remove both states. Repeated restores can leave unused files.

The version 1 format retains the dormant tracks store and previous settings.
Old attachments and records round-trip with backups. Drawn marks are excluded
from text highlights. Existing attached notes appear as page notes, retaining
their writing and available quotation. This compatibility behavior leaves the
stored originals intact. No playback, drawing or detection runs.

## Delivery

`frontend/scripts/build-offline.mjs` precaches the built app including workers,
fonts and WASM. The service worker uses versioned caches, waits for old tabs,
and serves cached navigation offline. The library checks cache membership.
Keep the same origin and browser profile across releases. Changing origins
requires an exported backup. An external legacy database or filesystem is
outside the browser library and is never automatically migrated or erased.
