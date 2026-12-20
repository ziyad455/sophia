# Sophia product requirements

**Accepted 2026-12-20.** This document supersedes the redesign and its feature
lists. Sophia is a free, open-source web reader for one person's private library.
Someone with no technical background can open the site, import a PDF and read.

## Reading journey

| ID | Acceptance criteria |
| --- | --- |
| R1 | Open directly to the library without registration, configuration or installation. Import PDFs only, copy them locally and leave originals untouched. Reopen recent books and edit their metadata. |
| R2 | Preserve the existing high-quality Original PDF viewer, navigation, zoom, in-document text search and fullscreen. A scan or image-only page opens without extraction. Preserve adjustable Reading Mode for usable text, the three reading moods and Arabic and English reading. |
| R3 | Select actual text in the document or Reading Mode to create a highlight or passage note. Recolor and delete highlights. Preserve attached writing and quotations when a highlight is deleted. Use the original mode when a location cannot be mapped reliably. |
| R4 | Apply selection eligibility per passage, including mixed PDFs. Image-only content has no selection substitute, drawing, passage tools or new passage attachments. General page and book notes, bookmarks and navigation remain available. |
| R5 | Create, edit, find and delete notes. Resume saved progress and return to bookmarks. Search library titles, authors, notes and quotations in Arabic and English and open matching items. Keep plain Markdown export within Annotations. |
| R6 | Store records in IndexedDB and managed PDFs in OPFS. After initial preparation, support offline reading, writing, search and backup. Show storage or save failures and never present a partial import as successful. |
| R7 | Export one portable library file, validate before replacing, preserve a recovery copy and allow undo. Preserve pre-existing local records, including older backups. Stale tabs must not overwrite a restored library or delete newer writing. |
| R8 | Show the most recently opened book in Continue Reading. Present clickable first-page thumbnails, titles, authors and progress in a responsive grid. Cache covers locally, rebuild missing ones offline and preserve source colors in every mood. Use a fallback only on failure. |
| R9 | Keep search and import in the header. Put mood previews, backup, restore and storage status in Library settings. Offer edit and confirmed deletion from each book’s menu. Protect unrelated books, recovery copies and original files. |

## Limits

No accounts, application server, external database, AI, OCR, image analysis,
simulated selection, graphical annotation tools, music, playlists, audio import,
sync or native desktop distribution. Browser storage can be lost. Explain backup
and restoration plainly. Optional installation never gates reading.

Keep large scans responsive. Profile the whole browser and its workers. Use a
four-core machine with 8 GB RAM, SSD and integrated graphics as a reference.
Provisional targets include a usable library within three seconds, an imported
large scan opening within five seconds and steady reading around 1 GiB or less.
Verify extended sessions separately. These targets are engineering goals.
