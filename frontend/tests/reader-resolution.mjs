import assert from 'node:assert/strict'

export async function verifyResolution({
  run,
  send,
  until,
  wait,
  importBook,
  waitForPage,
  selectPassage,
  snap,
}) {
  const page = '[data-pdf-viewer-page="1"]'
  const detail = page + ' [data-pdf-detail] img'
  async function display(width, height, dpr) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: false })
    await wait(350)
  }
  async function zoom(label) {
    await run(`$('[aria-label="Zoom level"]').click()`)
    const option = `[...document.querySelectorAll('[role=option]')].find(i=>i.textContent==='${label}')`
    await until(option)
    await run(`(${option}).click()`)
    await until(`$('[aria-label="Zoom level"]').innerText.includes('${label}')`)
    await wait(400)
  }
  async function check(density, scale, mark) {
    await until(
      `$('${detail}')?.naturalWidth > 0 && [...document.querySelectorAll('${detail}')].every(i=>Math.abs(i.naturalWidth - i.getBoundingClientRect().width*${density})<=1 && Math.abs(i.naturalHeight-i.getBoundingClientRect().height*${density})<=1)`,
    )
    const info = await run(`(()=>{
      const el=$('${page}')
      const box=el.getBoundingClientRect()
      const preview=el.querySelector('[data-pdf-render-layer]>img')
      const marks=[...el.querySelectorAll('[data-pdf-highlight-overlay]')].map(node=>{
          const r=node.getBoundingClientRect()
          return [r.left-box.left,r.top-box.top,r.width,r.height]
        })
      return {width:box.width,preview:preview.naturalWidth*preview.naturalHeight,filter:getComputedStyle(preview).filter,
        marks,
        pages:document.querySelectorAll('[data-pdf-viewer-page]').length,
        detailed:document.querySelectorAll('[data-pdf-detail]:has(img)').length}
    })()`)
    assert.equal(info.filter, 'none')
    assert.ok(info.preview > 0 && info.preview <= 602000)
    if (mark) {
      assert.equal(info.marks.length, mark.pdfRects.length)
      assert.ok(Math.abs(info.width - 595 * scale) < 1)
      mark.pdfRects.forEach((rect, index) => {
        const expected = [rect.x, rect.y, rect.width, rect.height].map((n) => n * scale)
        assert.ok(
          expected.every((v, i) => Math.abs(info.marks[index][i] - v) < 0.1),
          JSON.stringify({ info, expected }),
        )
      })
    }
    return info
  }
  for (const name of ['english', 'arabic', 'scanned']) {
    await display(1240, 850, 1)
    await importBook(name)
    await waitForPage()
    await zoom('100%')
    await check(2)
    let mark
    if (name !== 'scanned') {
      await selectPassage(name === 'arabic')
      await until(`$('[aria-label="Save highlight"]')`)
      await run(`$('[aria-label="Save highlight"]').click()`)
      await until("$('[data-pdf-highlight-overlay]')")
      mark = await run(
        "rows('highlights').then(rows=>rows.find(row=>location.pathname.endsWith(row.userBookId)))",
      )
      assert.match(mark.text, name === 'arabic' ? /\p{Script=Arabic}/u : /Sophia/)
    }
    for (const level of [50, 75, 100, 125, 150, 175, 200]) {
      await zoom(level + '%')
      const info = await check(2, level / 100, mark)
      if (name === 'scanned') {
        assert.ok(info.pages < 10)
        assert.ok(info.detailed <= 3)
      }
    }
    await display(1240, 850, 3)
    await check(3, 2, mark)
    await display(1240, 850, 1.25)
    await check(2, 2, mark)
    await display(1518, 900, 2)
    await check(2, 2, mark)
    await zoom('100%')
    for (const mood of ['warm-paper', 'night-study', 'printed-ink']) {
      await run(`$('[aria-label="Reader settings"]').click()`)
      await until(`$('input[name="reading-mood"][value="${mood}"]')`)
      await run(`$('input[name="reading-mood"][value="${mood}"]').click()`)
      await until(`$('.reader-mood-${mood}[data-reader-root]')`)
      await run(`$('[aria-label="Reader settings"]').click()`)
      await check(2, 1, mark)
      await snap('detail-' + name + '-' + mood)
    }
    if (mark)
      assert.deepEqual(await run(`rows('highlights').then(rows=>rows.find(m=>m.id==='${mark.id}'))`), mark)
    else {
      await run(`$('[aria-label="Toggle thumbnails"]').click()`)
      await until(`$('[data-pdf-viewer-thumbnail-option="3"]')`)
      await run(`$('[data-pdf-viewer-thumbnail-option="3"]').click()`)
      await until(`$('[data-pdf-viewer-page="3"] [data-pdf-detail] img')?.naturalWidth>0 && !$('${detail}')`)
    }
    await run("btn('Library').click()")
    await until("btn('Import Book')")
    console.log('PASS adaptive tiles, zoom, mood and overlay checks', name)
  }
}
