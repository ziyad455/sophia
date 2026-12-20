// Run after building and starting Vite preview on 127.0.0.1:4197.
import { createHash } from 'node:crypto'
import { PDFDocument, rgb } from 'pdf-lib'
import { chrome, wait, processes } from './cdp.mjs'
import { mkdtempSync, rmSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'

const origin = 'http://127.0.0.1:4197'
const dir = mkdtempSync(join(tmpdir(), 'sophia-review-'))
const { rpc, version, child } = await chrome(dir)
console.log(version.Browser, origin, dir)
async function tab() {
  const { targetId } = await rpc.send('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await rpc.send('Target.attachToTarget', { targetId, flatten: true })
  const send = (method, params = {}) => rpc.send(method, params, sessionId)
  await send('Page.enable')
  await send('Network.enable')
  await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1050,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
    window.confirm = () => true
    window.$ = s => document.querySelector(s)
    window.btn = name => [...document.querySelectorAll('button')].find(b=>b.innerText.trim()===name)
    window.change = (s,v) => {
      const el = $(s)
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,v)
      el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))
    }
    window.rows = async name => new Promise((resolve,reject)=>{
      const open = indexedDB.open('sophia-library')
      open.onsuccess=()=>{
        const db=open.result, req=db.transaction(name).objectStore(name).getAll()
        req.onsuccess=()=>resolve(req.result)
        req.onerror=()=>reject(req.error)
        db.close()
      }
    })
  `,
  })
  const run = async (expression) => {
    const r = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    })
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? expression)
    return r.result.value
  }
  async function until(expression) {
    console.log('Check', expression)
    for (let i = 0; i < 130; i++) {
      try {
        if (await run('!!(' + expression + ')')) return
      } catch {}
      await wait(80)
    }
    throw Error(expression + ' timed out. ' + (await run('document.body.innerText.slice(0,950)')))
  }
  async function file(selector, path) {
    const { root } = await send('DOM.getDocument')
    const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector })
    await send('DOM.setFileInputFiles', { nodeId, files: [path] })
  }
  await send('Page.navigate', { url: origin })
  await until("btn('Import Book') && btn('Back up library')")
  return { run, send, until, file }
}
const fixture = (name) => fileURLToPath(new URL('./fixtures/' + name, import.meta.url))
try {
  await rpc.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir, eventsEnabled: true })
  const { run, send, until, file } = await tab()
  async function settings() {
    await until("$('.settings-trigger')")
    await run("$('.settings-trigger').click()")
    await until("$('dialog[open]')")
  }
  async function snap(name) {
    if (!process.env.SOPHIA_SCREENSHOTS) return
    await wait(300)
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(join(process.env.SOPHIA_SCREENSHOTS, name + '.png'), Buffer.from(data, 'base64'))
  }
  await until('navigator.serviceWorker.controller')
  console.log(await run('navigator.storage.estimate()'))
  async function importBook(name) {
    await run("btn('Import Book').click()")
    await until('$(\'input[aria-label="Choose PDF file"]\')')
    await file('input[aria-label="Choose PDF file"]', fixture(name + '.pdf'))
    await until("!$('button[type=submit]').disabled")
    await run("$('button[type=submit]').click()")
  }
  async function waitForPage() {
    await until(
      "$('.pdf-tools-host') && $('[data-pdf-viewer-page]') && !document.body.innerText.includes('Rendering the page')",
    )
    await wait(450)
  }
  async function selectPassage(rtl = false) {
    const { x, y, width, height } = await run("$('[data-pdf-viewer-page]').getBoundingClientRect().toJSON()")
    const pointer = (type, offset) =>
      send('Input.dispatchMouseEvent', {
        type,
        x: x + ((rtl ? 580 - offset : offset) * width) / 595,
        y: y + (111 * height) / 842,
        button: 'left',
        buttons: type === 'mouseReleased' ? 0 : 1,
        clickCount: 1,
      })
    await pointer('mousePressed', 92)
    for (let i = 100; i < 283; i += 12) await pointer('mouseMoved', i)
    await pointer('mouseReleased', 278)
  }
  if (process.argv.includes('--quality')) {
    const { verifyResolution } = await import('./reader-resolution.mjs')
    await verifyResolution({ run, send, until, wait, importBook, waitForPage, selectPassage, snap })
  } else if (process.argv.includes('--large')) {
    const large = process.env.SOPHIA_LARGE_PDF
    assert.ok(large, 'Set SOPHIA_LARGE_PDF to the absolute path of a generated large PDF.')
    const memory = () => {
      const rows = processes(child.pid)
      if (!rows.length || rows.some((row) => row.pssKiB === null)) return null
      return Math.round(rows.reduce((n, row) => n + row.pssKiB, 0) / 1024)
    }
    const baseline = memory()
    const samples = []
    const timer = setInterval(() => {
      const sample = memory()
      if (sample !== null) samples.push(sample)
    }, 250)
    try {
      await run("btn('Import Book').click()")
      await until('$(\'input[aria-label="Choose PDF file"]\')')
      await file('input[aria-label="Choose PDF file"]', large)
      await until("!$('button[type=submit]').disabled")
      const start = performance.now()
      await run("$('button[type=submit]').click()")
      await until(
        "$('.pdf-tools-host') && $('[data-pdf-viewer-page]') && !document.body.innerText.includes('Rendering the page')",
      )
      console.log(
        'First page ms',
        Math.round(performance.now() - start),
        await run('navigator.storage.persisted()'),
      )
      await until(`(() => {
        const page=$('[data-pdf-viewer-page="1"]')
        const tiles=[...page.querySelectorAll('[data-pdf-detail] img')].filter(i=>i.naturalWidth)
        const bounds=page.getBoundingClientRect()
        const right=Math.min(bounds.right, innerWidth)-1
        const bottom=Math.min(bounds.bottom, innerHeight)-1
        return tiles.some(i=>{
          const r=i.getBoundingClientRect()
          return r.left<=right && r.right>=right && r.top<=bottom && r.bottom>=bottom
        })
      })()`)
      console.log('Lower right detail tile ms',Math.round(performance.now()-start))
      await wait(8000)
      console.log('PSS MiB', { baseline, peak: Math.max(...samples), reading: memory() })
      await run("btn('Library').click()")
      await until("btn('Back up library')")
      await until("$('.book-open img')?.naturalWidth>0")
      await wait(4000)
      console.log('After closing', memory())
      await settings()
      await run("btn('Back up library').click()")
      await until("document.body.innerText.includes('Backup prepared')")
      for (let i = 0; i < 200 && !readdirSync(dir).includes('sophia-library.sophia'); i++) await wait(100)
      const archive = join(dir, 'sophia-library.sophia')
      await file('input[accept=".sophia"]', archive)
      await until("btn('Undo restore')")
      await run("$('article button').click()")
      await until(
        "$('.pdf-tools-host') && $('[data-pdf-viewer-page]') && !document.body.innerText.includes('Rendering the page')",
      )
      console.log('PASS large backup and reopened restore', await run('navigator.storage.estimate()'))
    } finally {
      clearInterval(timer)
    }
  } else {
    await snap('empty')
    await settings()
    await until("document.body.innerText.includes('Ready for offline reading')")
    await run("$('dialog').close()")
    assert.equal(await run("!!$('audio, input[accept^=audio]')"), false)
    const resizeReader = async (width, height) => {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: width < 600,
      })
      await wait(350)
    }
    const notebook = '[data-reader-header] .reader-notebook'
    const thumbnails = '[aria-label="Toggle thumbnails"]'
    const clickControl = (selector) => run(`$('${selector}').click()`)
    await importBook('scanned')
    await waitForPage()
    await clickControl(notebook)
    await until("$('.annotations-empty')")
    await snap('reader-empty')
    if (await run(`!!$('[aria-label="Enter fullscreen"]')`)) {
      await clickControl('[aria-label="Enter fullscreen"]')
      await until(`$('[data-fullscreen=true] [data-pdf-tools] .reader-notebook')`)
      assert.equal(await run("document.querySelectorAll('.reader-notebook').length"), 1)
      await run('document.exitFullscreen()')
      await until("$('[data-fullscreen=false]')")
    }
    await clickControl(notebook)
    await until("!$('#reader-annotations')")
    await clickControl(thumbnails)
    await until(`$('[data-pdf-viewer-thumbnail-option="3"]')`)
    await clickControl('[data-pdf-viewer-thumbnail-option="3"]')
    await until(
      `$('[data-pdf-viewer-thumbnail-option="3"][aria-current="page"]') && $('[aria-label^="Current page 3."]')`,
    )
    await snap('reader-pages')
    await clickControl('[data-pdf-viewer-thumbnail-option="1"]')
    await until(`$('[data-pdf-viewer-thumbnail-option="1"][aria-current="page"]')`)
    await clickControl(thumbnails)
    await until("$('[data-sidebar-open=false]')")
    await wait(600)
    await selectPassage()
    await wait(400)
    assert.equal(
      await run(
        `!!$('[aria-label="Save highlight"], [aria-label="Add note about selected passage"], [aria-label*="drawing area"]')`,
      ),
      false,
    )
    assert.equal((await run("rows('highlights')")).length, 0)
    assert.equal((await run("rows('notes')")).length, 0)
    await run(`$('[aria-label="Bookmark page"]').click()`)
    await until(`$('[aria-label="Remove bookmark"]')`)
    await run("btn('Library').click()")
    await until("btn('Import Book')")
    console.log('PASS scan opens and bookmarks without passage tools')
    await until("$('.book-open img')?.naturalWidth>0")
    await snap('single')
    await importBook('english')
    await waitForPage()
    await selectPassage()
    await until(`$('[aria-label="Save highlight"]')`)
    await run(`$('[aria-label="Save highlight"]').click()`)
    await until("$('button[data-pdf-highlight-overlay]')")
    const [selected] = await run("rows('highlights')")
    assert.match(selected.text, /Sophia/)
    assert.equal(selected.mode, 'pdf')
    assert.ok(selected.pdfRects.length)
    await run("$('button[data-pdf-highlight-overlay]').click()")
    await until("btn('Add note')")
    await run(`change('[aria-label="Change highlight color"]','night-study-v2-2')`)
    await wait(300)
    assert.equal((await run("rows('highlights')"))[0].color, 'night-study-v2-2')
    await run("btn('Add note').click()")
    await until("$('textarea')")
    await run("change('textarea','my reflection كِتاب')")
    await until("btn('Save')")
    await run("btn('Save').click()")
    await until("!$('textarea')")
    console.log('PASS native PDF highlight, recolor and attached note')
    await send('Network.emulateNetworkConditions', {
      offline: true,
      latency: 0,
      downloadThroughput: 0,
      uploadThroughput: 0,
    })
    await send('Page.reload')
    await wait(400)
    await until("$('button[data-pdf-highlight-overlay]')")
    const pointer = await run(`$('${notebook}').getBoundingClientRect().toJSON()`)
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pointer.x + 12, y: pointer.y + 12 })
    await until(`$('[data-slot="tooltip-content"]')?.textContent.includes('Annotations')`)
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 })
    await clickControl('[aria-label="Search text"]')
    await until(`$('input[placeholder="Search text"]')`)
    await run(`change('input[placeholder="Search text"]','English')`)
    await until(`$('[data-slot="popover-content"]')?.innerText.includes('1 / 1')`)
    await clickControl('[aria-label="Search text"]')
    await clickControl(notebook)
    await until("btn('Export notes and quotations as Markdown')")
    await clickControl(thumbnails)
    await until("$('[data-pdf-viewer-thumbnail-option][aria-current=page] img')")
    assert.equal(await run(`$('${notebook}').getAttribute('aria-expanded')`), 'true')
    for (const mood of ['warm-paper', 'night-study', 'printed-ink']) {
      await clickControl('[aria-label="Reader settings"]')
      await until(`$('input[name="reading-mood"][value="${mood}"]')`)
      await clickControl(`input[name="reading-mood"][value="${mood}"]`)
      await until(`$('.reader-mood-${mood}[data-reader-root]')`)
      await clickControl('[aria-label="Reader settings"]')
      await wait(250)
      assert.equal(
        await run("getComputedStyle($('[data-document-thumbnail-sidebar]')).backgroundColor"),
        await run("getComputedStyle($('#reader-annotations')).backgroundColor"),
      )
      await run('document.activeElement.blur()')
      await snap('reader-' + mood)
      if (mood === 'night-study') {
        await resizeReader(838, 650)
        await snap('reader-tablet')
        assert.equal(await run("$('.reader-notebook').getBoundingClientRect().right < innerWidth"), true)
        assert.equal(
          await run(
            "$('#reader-annotations').getBoundingClientRect().left >= $('[data-reader-viewer-container]').getBoundingClientRect().right-1",
          ),
          true,
        )
        await resizeReader(375, 812)
        await until("$('#reader-annotations[aria-modal=true]')")
        await snap('reader-drawer')
        await clickControl('[aria-label="Close annotations"]')
        await until("!$('#reader-annotations')")
        await snap('reader-mobile')
        await clickControl(thumbnails)
        await until("$('[data-sidebar-open=false]')")
        await snap('reader-phone')
        assert.equal(await run("$('.reader-notebook').getBoundingClientRect().right < innerWidth"), true)
        await clickControl(notebook)
        await resizeReader(1440, 1050)
        await until("$('#reader-annotations:not([aria-modal])')")
        await clickControl(thumbnails)
        await until("$('[data-sidebar-open=true]')")
      }
    }
    await clickControl(thumbnails)
    await until("$('[data-sidebar-open=false]') && $('#reader-annotations')")
    console.log('PASS independent sidebars, all moods and responsive annotations')
    await run("btn('Export notes and quotations as Markdown').click()")
    await wait(450)
    const md = readFileSync(
      join(
        dir,
        readdirSync(dir).find((n) => n.endsWith('.md')),
      ),
      'utf8',
    )
    assert.match(md, /my reflection/)
    assert.match(md, /Sophia/)
    await send('Page.navigate', { url: origin })
    await until("btn('Back up library')")
    await until("[...document.querySelectorAll('.book-open img')].filter(img=>img.naturalWidth>0).length===2")
    await snap('two')
    await run(`change('[aria-label="Search library"]','Sophia')`)
    await until("$('ul button')")
    await run("$('.search-dismiss').click()")
    await settings()
    await run("btn('Back up library').click()")
    await until("btn('Cancel operation')")
    await run("btn('Cancel operation').click()")
    await until("document.body.innerText.includes('Operation cancelled')")
    await run("btn('Back up library').click()")
    await until("document.body.innerText.includes('Backup prepared')")
    await wait(600)
    const path = join(dir, 'sophia-library.sophia')
    const data = readFileSync(path)
    data[data.length - 1] ^= 1
    writeFileSync(join(dir, 'bad.sophia'), data)
    await file('input[accept=".sophia"]', join(dir, 'bad.sophia'))
    await until("document.body.innerText.includes('integrity check')")
    assert.equal((await run("rows('notes')"))[0].content, 'my reflection كِتاب')
    await run("$('dialog').close()")
    await run(`change('[aria-label="Search library"]','كتاب')`)
    await until("$('ul button')?.innerText.includes('reflection')")
    await run("$('ul button').click()")
    await until("btn('Go to source') && btn('Delete')")
    const second = await tab()
    await second.send('Page.bringToFront')
    await second.send('Page.navigate', { url: await run('location.href') })
    await second.until("btn('Edit') && btn('Go to source')")
    await second.run("btn('Edit').click()")
    await second.until("$('textarea')")
    await second.run("change('textarea','updated in another tab');btn('Save').click()")
    await second.until("!$('textarea') && document.body.innerText.includes('updated in another tab')")
    await send('Page.bringToFront')
    await run("btn('Delete').click()")
    await until("btn('Delete note')")
    await run("btn('Delete note').click()")
    await until("document.body.innerText.includes('Reload before deleting')")
    assert.equal((await run("rows('notes')"))[0].content, 'updated in another tab')
    console.log('PASS note link, edit and stale delete protection')
    await second.run(
      `$('[aria-label="Close annotations"]').click();$('button[data-pdf-highlight-overlay]').click()`,
    )
    await second.until(`$('[aria-label="Change highlight color"]')`)
    await second.run(`change('[aria-label="Change highlight color"]','night-study-v2-3')`)
    await wait(300)
    await run(`$('[aria-label="Back to annotations"]').click()`)
    await until(`$('[aria-label^="Close annotations"]')`)
    await run(
      `[...document.querySelectorAll('[role=tab]')].find(b=>b.innerText.includes('Highlights')).click()`,
    )
    await until(`$('[aria-label^="Delete highlight from"]')`)
    await run(`$('[aria-label^="Delete highlight from"]').click()`)
    await until("btn('Delete highlight')")
    await run("btn('Delete highlight').click()")
    await until("document.body.innerText.includes('This highlight changed')")
    assert.equal((await run("rows('highlights')")).length, 1)
    console.log('PASS stale highlight deletion rejected')
    await send('Page.navigate', { url: origin })
    await until("btn('Back up library')")
    await settings()
    await file('input[accept=".sophia"]', path)
    await until("btn('Undo restore')")
    assert.equal((await run("rows('highlights')")).length, 1)
    assert.equal((await run("rows('notes')"))[0].content, 'my reflection كِتاب')
    await second.run(`$('[aria-label="Bookmark page"]').click()`)
    await second.until("document.body.textContent.includes('replaced in another tab')")
    // Reopen in another tab on the new generation and write after restore.
    await second.send('Page.bringToFront')
    await second.send('Page.navigate', { url: origin })
    await second.until("btn('Undo restore')")
    await second.run(`change('[aria-label="Search library"]','reflection')`)
    await second.until("$('ul button')?.innerText.includes('reflection')")
    await second.run("$('ul button').click()")
    await second.until("btn('Edit')")
    await second.run("btn('Edit').click()")
    await second.until("$('textarea')")
    await second.run("change('textarea','saved after restore');btn('Save').click()")
    await second.until("!$('textarea') && document.body.innerText.includes('saved after restore')")
    await send('Page.bringToFront')
    await settings()
    await run("btn('Undo restore').click()")
    await until("btn('Back up library') && btn('Redo restore')")
    assert.equal((await run("rows('notes')"))[0].content, 'updated in another tab')
    await settings()
    await run("btn('Redo restore').click()")
    await until("btn('Undo restore')")
    assert.equal((await run("rows('notes')"))[0].content, 'saved after restore')
    console.log(
      'PASS Markdown, Arabic search, corrupt archive rejection, restore, stale writer rejection, undo',
    )
    for (const name of ['english', 'arabic']) {
      if (name === 'arabic') await importBook(name)
      else await run("$('article button').click()")
      await waitForPage()
      assert.equal(await run("!!(btn('Reading Mode') || btn('Original PDF') || $('[data-reading-page]'))"), false)
      await clickControl(notebook)
      await until("$('#reader-annotations') && $('.pdf-tools-host')")
      await clickControl(notebook)
      await send('Page.navigate', { url: origin })
      await until("btn('Back up library')")
      console.log('PASS offline PDF-only reader', name)
    }
    await until("[...document.querySelectorAll('.book-open img')].filter(img=>img.naturalWidth>0).length===3")
    await snap('books')
    await settings()
    await snap('moods')
    const covers =
      "Array.from(document.querySelectorAll('.book-open img'),img=>[img.src,getComputedStyle(img).filter])"
    const before = await run(covers)
    for (const mood of ['warm-paper', 'night-study', 'printed-ink']) {
      await run(`$('[data-mood="${mood}"]').click()`)
      await until(`document.documentElement.dataset.theme==='${mood}'`)
      assert.deepEqual(await run(covers), before)
      await run("$('dialog').close()")
      await snap(mood)
      await settings()
    }
    await run("$('dialog').close()")
    await send('Emulation.setDeviceMetricsOverride', {
      width: 375,
      height: 812,
      deviceScaleFactor: 1,
      mobile: true,
    })
    await snap('mobile')
    assert.equal(await run('document.documentElement.scrollWidth<=innerWidth'), true)
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 1050,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await run(`(async()=>{
      const dir=await (await navigator.storage.getDirectory()).getDirectoryHandle('sophia-covers-v1')
      for(const book of await rows('books')) await dir.removeEntry(book.mediaId??book.id)
    })()`)
    await send('Page.reload')
    await wait(400)
    await until("[...document.querySelectorAll('.book-open img')].filter(img=>img.naturalWidth>0).length===3")
    console.log('PASS cached covers, theme changes, mobile width and offline regeneration')
    await send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 1024 })
    await run("btn('Import Book').click()")
    await until('$(\'input[aria-label="Choose PDF file"]\')')
    await file('input[aria-label="Choose PDF file"]', fixture('scanned.pdf'))
    await until("!$('button[type=submit]').disabled")
    await run("$('button[type=submit]').click()")
    await until("document.body.innerText.includes('storage is full')")
    assert.equal((await run("rows('books')")).length, 3)
    await send('Storage.overrideQuotaForOrigin', { origin })
    await send('Page.navigate', { url: origin })
    await until("btn('Back up library')")
    console.log('PASS forced storage quota failure leaves library intact')
    // Extend a real archive with records from the retired v1 features.
    const original = readFileSync(path)
    const start = 4 + original.readUInt32LE()
    const manifest = JSON.parse(original.subarray(4, start))
    const records = manifest.records
    records.highlights.push({
      ...records.highlights[0],
      id: 'old-text',
      mode: 'reading',
      sourceBlockId: 'old-block',
      startOffset: 0,
      endOffset: 19,
      pdfRects: [],
      text: 'Earlier text anchor',
    })
    records.notes.push({
      ...records.notes[0],
      id: 'old-text-note',
      highlightId: 'old-text',
      quote: 'Earlier text anchor',
      content: 'Preserved margin note',
    })
    const scan = records.books.find((book) => book.title === 'scanned')
    const page = { userBookId: scan.id, pageStart: 1, pageEnd: 1 }
    records.highlights.push({
      ...records.highlights[0],
      ...page,
      bookId: scan.id,
      id: 'old-mark',
      graphical: true,
      text: 'Old quote',
    })
    records.notes.push({
      ...records.notes[0],
      ...page,
      id: 'old-note',
      content: 'Old reflection',
      highlightId: 'old-mark',
      quote: 'Old quote',
    })
    for (let i = 0; i < 51; i++)
      records.notes.push({ ...records.notes[0], id: 'many-' + i, content: 'Many matches ' + i })
    const bytes = Buffer.from('legacy-media')
    records.tracks.push({ id: 'old-file', title: 'old', mime: 'audio/wav' })
    manifest.files.push({
      id: 'old-file',
      size: bytes.length,
      hashes: [createHash('sha256').update(bytes).digest('hex')],
    })
    const header = Buffer.from(JSON.stringify(manifest))
    const length = Buffer.alloc(4)
    length.writeUInt32LE(header.length)
    const legacy = join(dir, 'legacy.sophia')
    writeFileSync(legacy, Buffer.concat([length, header, original.subarray(start), bytes]))
    await settings()
    await file('input[accept=".sophia"]', legacy)
    await until(
      "btn('Undo restore') && document.body.innerText.includes('scanned') && !document.body.innerText.includes('arabic')",
    )
    assert.equal(
      await run(`(async()=>{
      const root=await navigator.storage.getDirectory()
      const media=await root.getDirectoryHandle('sophia-media')
      const handle=await media.getFileHandle((await rows('tracks'))[0].mediaId)
      return (await handle.getFile()).text()
    })()`),
      'legacy-media',
    )
    await run(`change('[aria-label="Search library"]','Earlier text anchor')`)
    await until("$('ul button')?.innerText.includes('Earlier text anchor')")
    await run("$('ul button').click()")
    await waitForPage()
    await until("$('.reader-notebook')")
    if (!await run("!!$('#reader-annotations')")) await clickControl(notebook)
    await until("document.body.innerText.includes('Preserved margin note')")
    assert.equal(await run("!!btn('Reading Mode')"), false)
    await send('Page.navigate', { url: origin })
    await until("btn('Import Book')")
    console.log('PASS legacy text quotation and attached note open in PDF')
    await run(`change('[aria-label="Search library"]','Many matches')`)
    await until("btn('Show more results')")
    await run("btn('Show more results').click()")
    await until("document.querySelectorAll('ul button').length===51")
    await run(`change('[aria-label="Search library"]','Old reflection')`)
    await until("$('ul button')?.innerText.includes('Old reflection')")
    await run("$('ul button').click()")
    await waitForPage()
    await until("document.body.innerText.includes('Page note')")
    assert.equal(await run("!!$('[data-pdf-highlight-overlay]')"), false)
    assert.equal((await run("rows('notes')")).find((n) => n.id === 'old-note').highlightId, 'old-mark')
    console.log('PASS legacy archive, page note projection, dormant file and search pagination')
    await send('Page.navigate', { url: origin })
    await until("btn('Import Book')")
    const mixed = await PDFDocument.create()
    for (const fileName of ['english.pdf', 'scanned.pdf', 'english.pdf']) {
      const [page] = await mixed.copyPages(await PDFDocument.load(readFileSync(fixture(fileName))), [0])
      mixed.addPage(page)
    }
    mixed.getPage(0).drawRectangle({ x: 0, y: 0, width: 595, height: 490, color: rgb(0.1, 0.4, 0.8) })
    const mixedPath = join(dir, 'mixed.pdf')
    writeFileSync(mixedPath, await mixed.save())
    await run("btn('Import Book').click()")
    await until('$(\'input[aria-label="Choose PDF file"]\')')
    await file('input[aria-label="Choose PDF file"]', mixedPath)
    await until("!$('button[type=submit]').disabled")
    await run("$('button[type=submit]').click()")
    await waitForPage()
    await until(`$('[data-pdf-viewer-page="2"]')`)
    await until(`$('[data-pdf-viewer-page="1"] [data-pdf-detail] img')?.naturalWidth > 0`)
    await run(`$('[data-pdf-viewer-page="2"]').scrollIntoView({block:'center',behavior:'instant'})`)
    await until(`$('[aria-label^="Current page 2."]') && $('[data-pdf-viewer-page="2"] [data-pdf-detail] img')?.naturalWidth > 0`)
    await run(`$('[aria-label="Bookmark page"]').click()`)
    await until(`$('[aria-label="Go to bookmark"] option[value="2"]')`)
    await run(`$('[data-pdf-viewer-page="1"]').scrollIntoView({block:'center',behavior:'instant'})`)
    await until(`$('[aria-label^="Current page 1."]')`)
    await run(`change('[aria-label="Go to bookmark"]','2')`)
    await until(`$('[aria-label^="Current page 2."]') && $('[aria-label="Remove bookmark"]')`)
    console.log('PASS mixed PDF bookmark opens exact scan in Original PDF')
    await send('Page.navigate', { url: origin })
    await until("btn('Back up library')")
    await until("$('.resume-cover img')?.naturalWidth>0")
    const pixel = `(()=>{
      const img=$('.resume-cover img')
      const ctx=document.createElement('canvas').getContext('2d')
      ctx.drawImage(img,0,0,100,100)
      return [...ctx.getImageData(50,80,1,1).data]
    })()`
    for (const mood of ['warm-paper', 'night-study', 'printed-ink']) {
      await settings()
      await run(`$('[data-mood="${mood}"]').click()`)
      await until(`document.documentElement.dataset.theme==='${mood}'`)
      await run("$('dialog').close()")
      const color = await run(pixel)
      assert.ok(
        [26, 102, 204, 255].every((c, i) => Math.abs(c - color[i]) < 6),
        String(color),
      )
      assert.equal(await run("getComputedStyle($('.resume-cover img')).filter"), 'none')
    }
    console.log('PASS first-page color across moods')
    async function option(index) {
      await until("!$('[role=menuitem]')")
      await run("$('.book-options').click()")
      await until("$('[role=menuitem]')")
      await run(`document.querySelectorAll('[role=menuitem]')[${index}].click()`)
    }
    await option(0)
    await until("btn('Save details')")
    await run(`change('dialog[open] input','Mixed volume');btn('Save details').click()`)
    await until("$('.book-title').textContent==='Mixed volume'")
    await option(1)
    await until("$('#delete-title')")
    await run("btn('Cancel').click()")
    assert.equal((await run("rows('books')")).length, 3)
    const writing = await run("rows('notes')")
    const marks = await run("rows('highlights')")
    await option(1)
    await until("$('#delete-title')")
    await run("btn('Delete book').click()")
    await until("document.querySelectorAll('.book-open').length===2")
    assert.deepEqual(await run("rows('notes')"), writing)
    assert.deepEqual(await run("rows('highlights')"), marks)
    assert.equal((await run("rows('bookmarks')")).length, 1)
    console.log('PASS metadata, cancel and scoped book deletion')
    await run(`caches.keys().then(async keys => (await caches.open(keys[0])).delete('/sophia-192.png'))`)
    await send('Page.reload')
    await wait(500)
    await settings()
    await until("document.body.innerText.includes('Offline preparation incomplete')")
    assert.equal(await run("document.body.innerText.includes('Ready for offline reading')"), false)
    console.log('PASS missing offline asset detected')
  }
  assert.deepEqual(
    rpc.events
      .filter((e) => e.method === 'Runtime.exceptionThrown')
      .map(
        (e) => e.params.exceptionDetails.exception?.description ?? JSON.stringify(e.params.exceptionDetails),
      ),
    [],
  )
} finally {
  await rpc.send('Browser.close').catch(() => {})
  rpc.close()
  for (let i = 0; i < 50 && child.exitCode === null; i++) await wait(100)
  if (child.exitCode !== null) rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  else child.unref()
}
