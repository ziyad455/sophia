<p align="center">
  <img src="docs/images/icon.png" width="128" alt="Sophia icon: a woman reading under a golden halo">
</p>

<h1 align="center">Sophia</h1>

<p align="center">
  <strong>A quiet place to read PDFs, mark passages, and keep your thoughts.</strong><br>
  Free and open source. Your library stays on your computer. No account required.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-1.0.0-b8893d?style=flat-square" alt="Version 1.0.0">
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-0d1a24?style=flat-square" alt="Windows 10 and 11">
  <img src="https://img.shields.io/badge/Linux-deb%20%7C%20rpm%20%7C%20AppImage-0d1a24?style=flat-square" alt="Linux deb, rpm and AppImage">
  <img src="https://img.shields.io/badge/reads-English%20%C2%B7%20%D8%A7%D9%84%D8%B9%D8%B1%D8%A8%D9%8A%D8%A9-0d1a24?style=flat-square" alt="Reads English and Arabic">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-b8893d?style=flat-square" alt="MIT license"></a>
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#a-short-tour">Tour</a> ·
  <a href="#features">Features</a> ·
  <a href="#your-data">Your data</a> ·
  <a href="#questions">Questions</a> ·
  <a href="#development">Development</a>
</p>

![Sophia bookshelf with Meditations under Continue Reading and five classic books, each with its cover and progress bar](docs/images/library.png)

## Contents

- [What Sophia is](#what-sophia-is)
- [Install](#install)
- [A short tour](#a-short-tour)
- [Features](#features)
- [Reading themes](#reading-themes)
- [Your data](#your-data)
- [Updates and removal](#updates-and-removal)
- [What Sophia does not do](#what-sophia-does-not-do)
- [Questions](#questions)
- [Development](#development)
- [License](#license)

## What Sophia is

Sophia is a desktop app for people who read books as PDFs and want to remember what they read. It keeps your books on a shelf with their real covers, opens each one where you stopped, and stores every highlight and note beside the passage it belongs to.

| <img src="docs/images/read.svg" alt="" width="32"><br>Read | <img src="docs/images/note.svg" alt="" width="32"><br>Annotate | <img src="docs/images/save.svg" alt="" width="32"><br>Keep |
| :--- | :--- | :--- |
| Pick up where you left off. Zoom in on the original PDF or fit each page to your screen. | Highlight a sentence, write in the margin, and jump back to the passage from your notes. | Search across your shelf, export quotations and notes as Markdown, or back up the whole library. |

It runs on **Windows 10 and 11** and on **Linux**, works **offline**, and reads **English and Arabic** books.

## Install

> [!NOTE]
> **Version 1.0.0 is under validation and not published yet.** The commands and downloads below start working with the first release on [GitHub Releases](https://github.com/ziyad455/sophia/releases). Until then they stop with “no published release yet”, and you can [build Sophia yourself](#development).

### One command

Paste one line into a terminal. No programming tools or account are needed.

**Linux** (Ubuntu, Debian, Fedora and others)

```sh
curl -fsSL https://raw.githubusercontent.com/ziyad455/sophia/main/install.sh | sh
```

**Windows** (PowerShell)

```powershell
irm https://raw.githubusercontent.com/ziyad455/sophia/main/install.ps1 | iex
```

The command:

1. finds the newest release and the right file for your computer,
2. checks the download against the release’s `SHA256SUMS` file and stops if it does not match,
3. installs it. Linux uses your system’s package manager and asks for your password once. Windows installs for your user only.

Run it again later to move to a newer version. Your library is never touched.

<details>
<summary><strong>Prefer to read the script first?</strong></summary>

<br>

Download it, read it, then run it.

```sh
curl -fsSLO https://raw.githubusercontent.com/ziyad455/sophia/main/install.sh
less install.sh
sh install.sh
```

</details>

<details>
<summary><strong>Options</strong></summary>

<br>

Set these before the command, for example `curl … | SOPHIA_FORMAT=appimage sh` on Linux or `$env:SOPHIA_VERSION = '1.0.0'` on Windows.

| Setting | System | Effect |
| --- | --- | --- |
| `SOPHIA_VERSION` | Both | Install a specific version, such as `1.0.0`, instead of the newest. |
| `SOPHIA_FORMAT` | Linux | Choose `deb`, `rpm` or `appimage` instead of the detected format. |
| `SOPHIA_INSTALL_DIR` | Linux | Folder for the AppImage. The default is `~/.local/bin`. |
| `SOPHIA_INTERACTIVE=1` | Windows | Step through the installer yourself instead of installing silently. |
| `SOPHIA_DRY_RUN=1` | Both | Download and verify, then show the install command without running it. |

</details>

### Manual download

Pick the file that matches your computer from [GitHub Releases](https://github.com/ziyad455/sophia/releases).

| Your computer | File | How to install |
| --- | --- | --- |
| **Windows 10 or 11**, Intel or AMD 64-bit | `Windows-x64.exe` | Double-click the installer and follow the prompts. Open Sophia from Start. |
| **Ubuntu or Debian** | `Linux-x64.deb` or `Linux-ARM64.deb` | Open with your software installer and choose Install. |
| **Fedora** | `Linux-x64.rpm` or `Linux-ARM64.rpm` | Open with Software and choose Install. |
| **Any Linux**, portable | `Linux-x64.AppImage` or `Linux-ARM64.AppImage` | In file properties allow execution, then double-click the file. Some systems require FUSE. |

Most computers are **x64**. Use **ARM64** only on a 64-bit ARM computer. Check your computer’s About screen if unsure. Linux compatibility checks are [in progress](docs/context/verification-strategy.md).

<details>
<summary><strong>Windows shows a warning</strong></summary>

<br>

Early Windows installers may be unsigned and trigger SmartScreen or an unknown publisher warning, with the one-line command as well. Check the source and checksum before proceeding. Windows may also need internet access to install WebView2 the first time.

</details>

<details>
<summary><strong>Does it need the internet?</strong></summary>

<br>

Only to install. Linux package installers may need to retrieve system libraries. Once installed, reading and backups work locally.

</details>

## A short tour

### 1. Add a book

Choose **Import Book**, then drop a PDF on the page or browse for one. Sophia shows the first page as the cover and fills in the title, author and language when the PDF provides them. A small note under each field tells you whether it came from the PDF or from the file name. Change anything you like, then choose **Add to library**.

Sophia keeps its own copy of the book. Your original file is never changed or moved.

![The import page showing the cover of Meditations with its title, author and language filled in from the PDF](docs/images/import.png)

### 2. Read

The book opens in its original layout, on the page where you stopped. Use **Fit width**, **Fit page** or a custom zoom, turn on page thumbnails, search inside the book, bookmark a page, or go fullscreen.

### 3. Highlight and take notes

Select a passage to highlight it, then add a note if you want one. Open **Annotations** with the notebook button beside search to see every highlight and note in the book. **Go to source** takes you back to the exact passage.

![Meditations in Night Study with page thumbnails on the left, a highlighted sentence, and its note in the Annotations panel on the right](docs/images/annotations.png)

> [!TIP]
> **Reading a scan?** You can zoom, bookmark pages, and write page or book notes. Passage highlights require selectable text. Sophia does not run OCR.

### 4. Come back

Your shelf shows **Continue Reading** for the last book you opened and a progress bar under every cover. Search the library by title, author, note or quotation, in Arabic or English.

## Features

| Area | What you get |
| --- | --- |
| **Library** | A shelf of real covers with author and progress. Continue Reading for your latest book. Edit a book’s title, author and language, or remove it, from its menu. |
| **Importing** | Drop a PDF or browse for one. Cover preview, page count, and a suggested title, author and language. Unusable details such as “Microsoft Word - draft.docx” are ignored in favour of the file name. |
| **Reading** | The original PDF layout. Fit width, fit page and custom zoom. Page thumbnails, page navigation, bookmarks, search inside the book and fullscreen. |
| **Highlights** | Highlight selectable text in three colours. Recolour or delete a highlight. Deleting one keeps the note and quotation attached to it. |
| **Notes** | Notes on a passage, on a page, or on the whole book. Edit, find and delete them in the Annotations panel. |
| **Search** | Search titles, authors, notes and quotations across the whole library, in Arabic and English, and open the matching place. |
| **Export** | Export a book’s notes and quotations as plain Markdown. |
| **Themes** | Three reading moods for the app and the page: Printed Ink, Warm Paper and Night Study. |
| **Backups** | One portable `.sophia` file for the whole library. Restore it with undo and redo. |
| **Languages** | Reads English and Arabic books, and searches notes and quotations in both. |
| **Desktop** | Works offline. Remembers its window size and position. Opening Sophia twice focuses the window that is already open. |

## Reading themes

Open **Reader settings** to switch themes. Select a preview below to see it at full size.

| Printed Ink | Warm Paper | Night Study |
| :---: | :---: | :---: |
| [![Printed Ink with a dark toolbar and a cream page](docs/images/printed-ink.png)](docs/images/printed-ink.png) | [![Warm Paper with a light toolbar and a pale page](docs/images/warm-paper.png)](docs/images/warm-paper.png) | [![Night Study with light text on charcoal](docs/images/night-study.png)](docs/images/night-study.png) |

*Screenshots show public-domain classics as sample books. The passage is from Meditations in George Long’s translation.*

## Your data

**Where it lives.** Everything stays in Sophia’s own folder on your computer, named `io.github.ziyad455.sophia`. It sits under `%APPDATA%` on Windows and under `$XDG_DATA_HOME` on Linux, which is usually `~/.local/share`. Nothing is uploaded and there is no account.

**Backing up.** Choose **Library settings → Back up library** and save the `.sophia` file on a separate drive. It contains your books, notes, highlights, bookmarks, progress and reader preferences.

> [!IMPORTANT]
> Treat a backup as private. It is unencrypted.

**Restoring.** Choose **Restore library** to select a backup, including one from the former web edition. Confirm replacement. **Undo restore** and **Redo restore** switch between the two libraries, including later edits. Another restore replaces the previous recovery copy. Sophia does not automatically import browser data.

## Updates and removal

**Updating.** Release builds check GitHub when Sophia starts. In **Library settings**, turn automatic checks off or check manually. Choose **Install and restart** when ready. For DEB or RPM, install the newer package through your system installer, or run the [one-line command](#one-command) again. An offline check can fail without affecting your books.

**Removing.** Back up first. Uninstall from Windows Settings or Linux Software, or remove the AppImage. Leave any data removal option unchecked. Reinstalling under the same user account reuses your library.

<details>
<summary><strong>Erasing your library on purpose</strong></summary>

<br>

Close Sophia and remove only the folder named **io.github.ziyad455.sophia** under Windows **%APPDATA%** or Linux **$XDG_DATA_HOME** (usually **~/.local/share**). This also removes the recovery copy. Your original PDFs remain separate.

</details>

## What Sophia does not do

Sophia stays small on purpose. It has no accounts, no cloud sync, no telemetry, no AI features, no OCR for scanned pages, no drawing tools and no audio. It opens PDFs only. There is no macOS or mobile version.

## Questions

<details>
<summary><strong>Is it really free?</strong></summary>

<br>

Yes. Sophia is open source under the [MIT license](LICENSE). There is no paid tier and no account.

</details>

<details>
<summary><strong>Does Sophia ever go online?</strong></summary>

<br>

Only to look for a new version on GitHub when it starts, and you can turn that off in **Library settings**. Reading, notes, search and backups all work offline.

</details>

<details>
<summary><strong>What happens to my original PDF?</strong></summary>

<br>

Nothing. Sophia copies the book into its own folder and reads from that copy. You can move or delete the original afterwards.

</details>

<details>
<summary><strong>Can it read Arabic books?</strong></summary>

<br>

Yes. Sophia reads Arabic and English PDFs and searches your notes and quotations in both.

</details>

<details>
<summary><strong>Why can’t I highlight this page?</strong></summary>

<br>

The page is probably a scan, which is a picture of text. Highlights need text you can select. You can still bookmark the page and write a page note.

</details>

<details>
<summary><strong>I used the old web version. Can I keep my library?</strong></summary>

<br>

Yes, if you saved a backup there. Choose **Library settings → Restore library** and pick that file. Sophia does not automatically import browser data.

</details>

## Development

Sophia is a [Tauri v2](https://v2.tauri.app/) app. The interface is React and TypeScript, PDFs are rendered by [EmbedPDF](https://www.embedpdf.com/) with PDFium, and a small Rust core keeps the library in SQLite and managed files.

You need Node.js 24, stable Rust and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your system.

```sh
npm ci
npm ci --prefix frontend
npm run dev      # start the app
npm run check    # lint, tests and build
```

| Folder | Contents |
| --- | --- |
| `frontend/` | The React library, import page and reader, with their tests. |
| `src-tauri/` | The Rust core: storage, backups, updates and the app window. |
| `scripts/` | Release tooling and the installer tests. |
| `docs/` | Requirements, architecture, decisions and verification results. |
| `install.sh`, `install.ps1` | The one-command installers. |

Start with [desktop setup, builds and releases](docs/desktop.md). The [documentation index](docs/README.md) links the requirements, architecture and verification results, and the [changelog](CHANGELOG.md) lists what changed.

## License

Sophia is released under the [MIT license](LICENSE).

<p align="center">
  <img src="docs/images/sophia.svg" width="40" alt=""><br>
  <em>A place beyond the noise.</em>
</p>
