# Architecture decisions

Accepted 2026-12-20. These decisions replace earlier product and platform plans.

## Static web application

**Context.** A single reader needs a private library with no setup.
**Decision.** Keep React, TypeScript and EmbedPDF/PDFium. Serve static assets
and use a service worker after the initial visit. Retire Express, PostgreSQL,
Prisma, authentication and AI infrastructure.
**Consequence.** No personal-data API or service credentials. The static origin
must remain stable. Existing external data remains separate.

## Browser-local storage and backup

**Context.** Existing libraries and portable files contain valuable personal work.
**Decision.** Keep IndexedDB v1, OPFS and the current archive format. Keep
unsupported old records and files only for compatibility. Validate staged files
before activation and guard transactions against stale library generations.
**Consequence.** A backup can contain dormant legacy files. Restore needs space
for two libraries. Readers should keep an independent downloaded backup.

## Text-only passage actions

**Context.** PDF pages vary in whether they contain selectable text.
**Decision.** Start each book in Original PDF so an inherited text mode cannot delay a scan. Reuse original PDF selection and reflow selection. Require text for
new passage annotations. Retain PDF text coordinates to paint native selections.
Allow general notes and bookmarks on every page. Retire graphical annotations,
image processing, simulated selection, music and playback.
**Consequence.** Scans remain readable. Only actual text supports new passage
annotations. Legacy writing remains accessible by page.

## First-page covers

**Context.** Existing and newly imported books need recognizable covers offline.
**Decision.** Use the shared PDFium worker to render page one for both scanned
and selectable files. Keep the derived image separate from the PDF, reader
filters and portable library. Use theme-aware illustration for empty states.
**Consequence.** No external cover service or artificial book artwork. A cold
library or restore may need time and working memory to rebuild thumbnails.
