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
  <a href="#-install-sophia">Install</a> ·
  <a href="#-your-first-book">First book</a> ·
  <a href="#-reading-themes">Themes</a> ·
  <a href="#-backups">Backups</a> ·
  <a href="#-questions">Questions</a> ·
  <a href="#-development">Development</a> ·
  <a href="docs/README.md">Documentation</a>
</p>

![Sophia bookshelf with Continue Reading, five PDF covers, and individual progress bars](docs/images/library.png)

<p align="center"><em>Open Sophia and your shelf is waiting, right where you left it.</em></p>

## ✨ What Sophia does

| <img src="docs/images/read.svg" alt="" width="32"><br>Read | <img src="docs/images/note.svg" alt="" width="32"><br>Annotate | <img src="docs/images/save.svg" alt="" width="32"><br>Keep |
| :--- | :--- | :--- |
| Pick up where you left off. Zoom in on the original PDF or fit each page to your screen. | Highlight a sentence, write in the margin, and jump back to the passage from your notes. | Search across your shelf, export quotations and notes as Markdown, or back up the whole library. |

- 📚 **A shelf, not a file list.** Every book shows its real cover, its author and how far you have read.
- 🪄 **Drop in a PDF and it is ready.** Sophia reads the cover, title and author from the file for you.
- 🖍️ **Highlights that lead somewhere.** Each note remembers its passage, so one click takes you back.
- 🌗 **Three reading moods.** Paper by day, charcoal by night.
- 🔎 **Search everything.** Titles, authors, notes and quotations, in Arabic and English.
- 🔒 **Yours alone.** No account, no cloud, no tracking. Your books never leave your computer.

## 📥 Install Sophia

> [!NOTE]
> **Version 1.0.0 is under validation.** Installers will appear on [GitHub Releases](https://github.com/ziyad455/sophia/releases) once it is published. Until then you can [build it yourself](#-development).

No programming tools or account are needed. Pick the row that matches your computer.

| Your computer | Download | How to install |
| --- | --- | --- |
| 🪟 **Windows 10 or 11**, Intel or AMD 64-bit | `Windows-x64.exe` | Double-click the installer and follow the prompts. Open Sophia from Start. |
| 🐧 **Ubuntu** | `Linux-x64.deb` or `Linux-ARM64.deb` | Open with your software installer and choose Install. |
| 🎩 **Fedora** | `Linux-x64.rpm` or `Linux-ARM64.rpm` | Open with Software and choose Install. |
| 📦 **Any Linux**, portable | `Linux-x64.AppImage` or `Linux-ARM64.AppImage` | In file properties allow execution, then double-click the file. Some systems require FUSE. |

<details>
<summary><strong>Not sure which file to pick?</strong></summary>

<br>

Most computers are **x64**. Use **ARM64** only on a 64-bit ARM computer. Check your computer’s About screen if unsure. Linux compatibility checks are [in progress](docs/context/verification-strategy.md).

</details>

<details>
<summary><strong>Windows shows a warning</strong></summary>

<br>

Early Windows installers may be unsigned and trigger SmartScreen or an unknown publisher warning. Check the source and checksum before proceeding. Windows may also need internet access to install WebView2 the first time.

</details>

<details>
<summary><strong>Does it need the internet?</strong></summary>

<br>

Only to install. Linux package installers may need to retrieve system libraries. Once installed, reading and backups work locally.

</details>

## 📖 Your first book

**1. Add it.** Choose **Import Book**, then drop a PDF on the page or browse for one. Sophia shows the first page as the cover and fills in the title, author and language when the PDF provides them. A small note tells you where each detail came from. Change anything you like, then choose **Add to library**. Your original file is never touched.

![The import page showing the cover of Meditations with its title, author and language filled in from the PDF](docs/images/import.png)

**2. Read it.** You see the original PDF layout. Use **Fit width**, **Fit page**, or a custom zoom level for comfortable reading.

**3. Mark it.** Select a passage to highlight it and add a note. Open **Annotations** with the notebook beside search. Choose **Go to source** to revisit the passage.

![A highlighted sentence in Night Study with thumbnails on the left and its margin note on the right](docs/images/annotations.png)

**4. Come back to it.** Return to the library and use **Continue Reading** next time. Search by title, author, note, or quotation in Arabic or English.

> [!TIP]
> **Reading a scan?** You can zoom, bookmark pages, and write page or book notes. Passage highlights require selectable text. Sophia does not run OCR.

## 🎨 Reading themes

Open **Reader settings** to switch themes. Select a preview below to see it at full size.

| ☀️ Printed Ink | 📜 Warm Paper | 🌙 Night Study |
| :---: | :---: | :---: |
| [![Printed Ink with a dark toolbar and paper page](docs/images/printed-ink.png)](docs/images/printed-ink.png) | [![Warm Paper with a light toolbar and cream page](docs/images/warm-paper.png)](docs/images/warm-paper.png) | [![Night Study with light text on charcoal](docs/images/night-study.png)](docs/images/night-study.png) |

*Screenshots show Sophia running with fictional sample books.*

## 💾 Backups

Choose **Library settings → Back up library**. Save the `.sophia` file on a separate drive. It contains your books, notes, highlights, bookmarks, progress and reader preferences.

> [!IMPORTANT]
> Treat a backup as private. It is unencrypted.

Choose **Restore library** to select a backup, including one from the former web edition. Confirm replacement. **Undo restore** and **Redo restore** switch between the two libraries, including later edits. Another restore replaces the previous recovery copy. Sophia does not automatically import browser data.

## 🔄 Updates and removal

**Updating.** Release builds check GitHub when Sophia starts. In **Library settings**, turn automatic checks off or check manually. Choose **Install and restart** when ready. For DEB or RPM, install the newer package through your system installer. An offline check can fail without affecting your books.

**Removing.** Back up first. Uninstall from Windows Settings or Linux Software, or remove the AppImage. Leave any data removal option unchecked. Reinstalling under the same user account reuses your library.

<details>
<summary><strong>Erasing your library on purpose</strong></summary>

<br>

Close Sophia and remove only the folder named **io.github.ziyad455.sophia** under Windows **%APPDATA%** or Linux **$XDG_DATA_HOME** (usually **~/.local/share**). This also removes the recovery copy. Your original PDFs remain separate.

</details>

## ❓ Questions

<details>
<summary><strong>Is it really free?</strong></summary>

<br>

Yes. Sophia is open source under the [MIT license](LICENSE). There is no paid tier and no account.

</details>

<details>
<summary><strong>Where are my books kept?</strong></summary>

<br>

On your computer, in Sophia’s own data folder. Sophia keeps a copy of each PDF you import and leaves the original where it was. Nothing is uploaded.

</details>

<details>
<summary><strong>Does Sophia ever go online?</strong></summary>

<br>

Only to look for a new version on GitHub when it starts, and you can turn that off in **Library settings**. Reading, notes, search and backups all work offline.

</details>

<details>
<summary><strong>Can it read Arabic books?</strong></summary>

<br>

Yes. Sophia reads Arabic and English PDFs and searches your notes and quotations in both.

</details>

<details>
<summary><strong>I used the old web version. Can I keep my library?</strong></summary>

<br>

Yes, if you saved a backup there. Choose **Library settings → Restore library** and pick that file. Sophia does not automatically import browser data.

</details>

<details>
<summary><strong>Is there a Mac version?</strong></summary>

<br>

Not yet. Sophia is built for Windows and Linux.

</details>

## 🛠 Development

Sophia is a [Tauri v2](https://v2.tauri.app/) desktop app with a React and TypeScript reader. You need Node.js 24, stable Rust and the Tauri prerequisites for your system.

```sh
npm ci
npm ci --prefix frontend
npm run dev      # start the app
npm run check    # lint, tests and build
```

See [setup, builds and releases](docs/desktop.md), [verification results](docs/context/verification-strategy.md) and the [changelog](CHANGELOG.md).

---

<p align="center">
  <img src="docs/images/sophia.svg" width="40" alt=""><br>
  <em>A place beyond the noise.</em><br>
  <sub>Released under the <a href="LICENSE">MIT license</a>.</sub>
</p>
