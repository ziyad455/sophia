# Sophia product requirements

Sophia is a free, open-source offline desktop reader for Windows 10/11 x64 and Linux x64 and ARM64. Distribute per-user NSIS, AppImage, DEB and RPM packages. No web edition.

## Reading journey

| ID | Acceptance criteria |
| --- | --- |
| R1 | Open directly to the library without registration or manual configuration. Import PDFs only, copy them locally and leave originals untouched. Reopen recent books and edit their metadata. |
| R2 | Preserve the existing high-quality Original PDF viewer, navigation, zoom, in-document text search and fullscreen. A scan or image-only page opens without extraction. Use the original PDF layout exclusively. Support all three reading moods and Arabic and English reading. |
| R3 | Select actual text in the PDF to create a highlight or passage note. Recolor and delete highlights. Preserve attached writing and quotations when a highlight is deleted. Open the saved page for older passages that lack PDF coordinates. |
| R4 | Apply selection eligibility per passage, including mixed PDFs. Image-only content has no selection substitute, drawing, passage tools or new passage attachments. General page and book notes, bookmarks and navigation remain available. |
| R5 | Create, edit, find and delete notes. Resume saved progress and return to bookmarks. Search library titles, authors, notes and quotations in Arabic and English and open matching items. Keep plain Markdown export within Annotations. |
| R6 | Store records in SQLite and managed PDFs and covers in application data. Support offline reading, writing, search and backup. Show storage or save failures and never present a partial import as successful. |
| R7 | Export one portable library file, validate before replacing, preserve a recovery copy and allow undo. Preserve pre-existing local records, including older backups. Stale writes must not overwrite a restored library or delete newer writing. |
| R8 | Show the most recently opened book in Continue Reading. Present clickable first-page thumbnails, titles, authors and progress in a responsive grid. Cache covers locally, rebuild missing ones offline and preserve source colors in every mood. Use a fallback only on failure. |
| R9 | Keep search and import in the header. Put mood previews, backup, restore and update controls in Library settings. Offer edit and confirmed deletion from each book’s menu. Protect unrelated books, recovery copies and original files. |

## Limits

No accounts, application server, external database, AI, OCR, image analysis,
simulated selection, graphical annotation tools, music, playlists, audio import,
sync or telemetry. Preserve data through uninstall and reinstall. Focus the existing instance on relaunch and remember window geometry. Offer signed stable updates with consent, optional startup checks and manual checks. Respect system package managers.

Keep large scans responsive. Profile the desktop process tree and its workers. Use a
four-core machine with 8 GB RAM, SSD and integrated graphics as a reference.
Provisional targets include a usable library within three seconds, an imported
large scan opening within five seconds and steady reading around 1 GiB or less.
Verify extended sessions separately. These targets are engineering goals.
