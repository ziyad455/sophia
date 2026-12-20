<p align="center">
  <img src="docs/images/sophia.svg" width="76" alt="">
</p>

<h1 align="center">Sophia</h1>

<p align="center">
  <strong>A quiet place to read PDFs, mark passages, and keep your thoughts.</strong><br>
  Free and open source. Your library stays in your browser. No account required.
</p>

<p align="center">
  <a href="#first-book">First book</a> ·
  <a href="#reading-themes">Reading themes</a> ·
  <a href="#backups">Backups</a> ·
  <a href="#development">Development</a> ·
  <a href="docs/README.md">Documentation</a>
</p>

![Sophia bookshelf with Continue Reading, five PDF covers, and individual progress bars](docs/images/library.png)

| <img src="docs/images/read.svg" alt="" width="32"><br>Read | <img src="docs/images/note.svg" alt="" width="32"><br>Annotate | <img src="docs/images/save.svg" alt="" width="32"><br>Keep |
| :--- | :--- | :--- |
| Pick up where you left off. Read the original pages or adjust the text in Reading Mode. | Highlight a sentence, write in the margin, and jump back to the passage from your notes. | Search across your shelf, export quotations and notes as Markdown, or back up the whole library. |

## First book

1. Choose **Import Book**, select a PDF, check its title and author, and choose **Add to Library**. Sophia uses the first page as the cover and leaves your original file untouched.
2. Start in **Original PDF** to see the page as published. When the book contains usable text, switch to **Reading Mode** for adjustable typography.
3. Select a passage to highlight it and add a note. Open **Annotations** with the notebook beside search. Choose **Go to source** to revisit the passage.
4. Return to the library and use **Continue Reading** next time. Search by title, author, note, or quotation in Arabic or English.

![A highlighted sentence in Night Study with thumbnails on the left and its margin note on the right](docs/images/annotations.png)

**Reading a scan?** You can zoom, bookmark pages, and write page or book notes. Passage highlights require selectable text. Sophia does not run OCR.

## Reading themes

Open **Reader settings** to switch themes. Select a preview below to see it at full size.

| Printed Ink | Warm Paper | Night Study |
| :---: | :---: | :---: |
| [![Printed Ink with a dark toolbar and paper page](docs/images/printed-ink.png)](docs/images/printed-ink.png) | [![Warm Paper with a light toolbar and cream page](docs/images/warm-paper.png)](docs/images/warm-paper.png) | [![Night Study with light text on charcoal](docs/images/night-study.png)](docs/images/night-study.png) |

*Screenshots show Sophia running with fictional sample books.*

## Backups

> [!IMPORTANT]
> Your library belongs to this site and browser profile. Clearing site data or browser storage eviction can erase it. Changing browsers, profiles, or site addresses opens a different library. **Keep a copy outside the browser.**

Open **Library settings** beside **Import Book**.

- **Back up library** saves a portable `.sophia` file with your PDFs, highlights, notes, bookmarks, progress, and preferences.
- **Restore library** replaces the active library. Back up the current one first. **Undo restore** and **Redo restore** switch between the two copies, including edits made before undo. Restoring another backup replaces the recovery copy.
- **Offline reading** is available once the settings panel says **Ready for offline reading**. Reopen the same site in the same profile. Installing Sophia is optional.

Deleting a book from its three-dot menu also removes its local annotations, bookmarks, and progress. The source PDF stays on your device.

## Development

Use **Node.js 24** and npm. From the repository root, run

```sh
npm ci --prefix frontend
npm run dev
```

Open the local URL printed by Vite. The app needs no API server, database service, or environment file.

| Area | Implementation |
| --- | --- |
| Interface | React, TypeScript, and Vite |
| PDF reader | EmbedPDF and PDFium in WebAssembly, with higher detail for visible pages |
| Local library | IndexedDB for records and the browser's origin private file system (OPFS) for PDFs and covers |
| Offline use | A service worker caches the production app |

### Verify a production build

```sh
npm test
npm run lint
npm run build
npm --prefix frontend run preview -- --host 127.0.0.1 --port 4197 --strictPort
```

With preview running, use a second terminal on Linux with Chrome for the [browser checks](docs/context/verification-strategy.md).

```sh
npm --prefix frontend run test:browser
npm --prefix frontend run test:browser -- --quality
```

For static hosting, serve `frontend/dist` at the root of a stable HTTPS origin. Serve static assets and the service worker directly and route application navigation to `index.html`. Offline caching runs in production builds.

---

[Product requirements](docs/product-requirements.md) · [Architecture](docs/architecture.md) · [Decisions](docs/context/architecture-decisions.md) · [Roadmap](docs/roadmap.md) · [Glossary](GLOSSARY.md) · [MIT license](LICENSE)
