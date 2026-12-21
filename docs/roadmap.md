# Reader roadmap

The active scope is [the simplified reader](product-requirements.md).
Prioritize these checks before wider distribution.

| Priority | Work | Evidence of completion |
| --- | --- | --- |
| 1 | Preserve local libraries through updates and restores | Test real release upgrades, cancelled and interrupted writes, storage exhaustion, older backups and undo across restarts. Verify safe reclamation of unused files. |
| 2 | Verify reading and annotations | Exercise mixed text and image PDFs, Arabic and English selection, text anchors, bookmarks and notes across reading themes, zoom and rotation. Include small screens and keyboard access. |
| 3 | Verify offline and large-library performance | Measure cold cover regeneration and warm shelf scrolling. Test clean and prepared profiles on the supported desktop platforms, hundreds of books, thousands of notes, repeated opens and four-to-five-hour reading sessions on reference hardware. |

Keep changes small. Each fix should include a regression check on the existing
reader. Earlier redesign tickets are retired.
