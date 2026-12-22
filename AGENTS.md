# Sophia contributor guidance

Sophia is a free, open-source local-first Tauri v2 desktop PDF reader. Prioritize reading,
highlighting actual text and writing notes. The current
[requirements](docs/product-requirements.md), [architecture](docs/architecture.md)
and [decisions](docs/context/architecture-decisions.md) supersede earlier plans.
The general product interview is closed.

- Reuse the React/TypeScript reader and EmbedPDF/PDFium. Support Arabic and English.
- Open image-only pages directly. Passage actions require real text. Keep general
  page and book notes independent. No drawing, detection, OCR, AI, audio, accounts,
  authentication, backend, external database or cloud synchronization.
- Protect SQLite records, managed files, version 1 backup compatibility
  and undo. Never clear user storage or silently fall back to temporary imports.
- Use disposable profiles and generated fixtures for tests. See
  [verification](docs/context/verification-strategy.md). Report evidence and gaps.
- Historical experiments and measurements are reference material only. Use
  current desktop verification procedures. Installed skills are tools, not product requirements.
- No deployment, publication, commits or deletion of personal data without explicit permission.
