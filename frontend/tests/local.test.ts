import assert from 'node:assert/strict'
import test from 'node:test'
import { validateBackupRecords } from '../src/local/validate-backup.ts'
import { validPdfRect, isTextHighlight, noteForReader } from '../src/local/annotations.ts'
import { nextRevision, hasPdfEnvelope } from '../src/local/library.ts'
import { DEFAULT_READER_PREFERENCES } from '../src/features/reader/preferences/reader-preferences.defaults.ts'

const id = crypto.randomUUID()
const time = '2026-12-14T00:00:00.000Z'
const rect = { pageNumber: 2, x: 30, y: 10, width: 20, height: 10, pageWidth: 50, pageHeight: 100 }
const records = {
  books: [
    {
      id,
      userBookId: id,
      bookId: id,
      title: 'كتاب',
      language: 'ar',
      currentPage: 2,
      addedAt: time,
      lastOpenedAt: time,
      progressPercent: 25,
    },
  ],
  highlights: [
    {
      id: 'mark',
      userBookId: id,
      bookId: id,
      mode: 'pdf',
      text: 'A selected passage',
      color: 'night-study-v2-1',
      createdAt: time,
      updatedAt: time,
      pageStart: 2,
      pageEnd: 3,
      pdfRects: [rect, { ...rect, pageNumber: 3 }],
    },
  ],
  notes: [
    {
      id: 'note',
      userBookId: id,
      content: 'Reflection',
      highlightId: 'mark',
      context: 'highlight',
      pageStart: 2,
      pageEnd: 3,
      createdAt: time,
      updatedAt: time,
    },
  ],
  settings: [{ id: 'reader', preferences: DEFAULT_READER_PREFERENCES }],
  tracks: [],
  bookmarks: [{ id: id + '-2', bookId: id, page: 2 }],
}

test('a text highlight and its note and bookmark can be restored', () => {
  assert.doesNotThrow(() => validateBackupRecords(records))
})
test('same-millisecond edits and clock rollback still advance the revision', () => {
  const future = new Date(Date.now() + 5000).toISOString()
  assert.ok(nextRevision(future) > future)
})
for (const [key, value] of Object.entries({ x: -1, y: NaN, width: -1, height: 0, pageNumber: 1.5 })) {
  test('reject invalid ' + key + ' in restored PDF text coordinates', () => {
    const data = structuredClone(records)
    Object.assign(data.highlights[0].pdfRects[0], { [key]: value })
    assert.throws(() => validateBackupRecords(data))
  })
}
const invalid: Record<string, (data: typeof records) => void> = {
  'bad date': (data) => Object.assign(data.books[0], { lastOpenedAt: 7 }),
  'inaccessible book ID': (data) =>
    Object.assign(data.books[0], { id: 'book1', userBookId: 'book1', bookId: 'book1' }),
  'blank text': (data) => (data.highlights[0].text = '  '),
  'missing PDF text coordinates': (data) => (data.highlights[0].pdfRects = []),
  'wrong page range': (data) => (data.highlights[0].pageEnd = 2),
  'dangling attachment': (data) => data.highlights.pop(),
  'invalid settings': (data) => Object.assign(data.settings[0], { preferences: { pdfZoom: -1 } }),
  'broken bookmark': (data) => data.bookmarks[0].page++,
}
for (const [reason, corrupt] of Object.entries(invalid)) {
  test('restore rejects ' + reason, () => {
    const data = structuredClone(records)
    corrupt(data)
    assert.throws(() => validateBackupRecords(data))
  })
}

test('legacy annotations retain their writing without providing a new selection', () => {
  const mark = { ...records.highlights[0], graphical: true, text: 'Old quotation' }
  const note = records.notes[0]
  assert.equal(isTextHighlight(mark), false)
  assert.equal(isTextHighlight(records.highlights[0]), true)
  const visible = noteForReader(note, mark)
  assert.equal(visible.context, 'page')
  assert.equal(visible.highlightId, null)
  assert.equal(visible.content, note.content)
  assert.equal(visible.quote, mark.text)
  assert.equal(note.highlightId, 'mark')
  assert.doesNotThrow(() => validateBackupRecords({ ...records, highlights: [mark] }))
})

test('an incomplete PDF header does not qualify as a complete file', async () => {
  assert.equal(await hasPdfEnvelope(new Blob(['%PDF-1.7\ntruncated'])), false)
})

test('clipped and empty rectangles cannot invalidate a new passage note backup', () => {
  const pdfRects = [{ ...rect, x: -1 }, rect, { ...rect, width: 0 }].filter(validPdfRect)
  assert.deepEqual(pdfRects, [rect])
  const note = {
    ...records.notes[0],
    context: 'passage',
    highlightId: null,
    anchor: { mode: 'pdf', pdfRects },
  }
  assert.doesNotThrow(() => validateBackupRecords({ ...records, notes: [note] }))
})

test('older text-only highlights, notes and settings remain restorable without PDF rectangles', () => {
  const legacy = structuredClone(records)
  Object.assign(legacy.settings[0].preferences, { readerMode: 'reading', readingFontSize: 18 })
  Object.assign(legacy.highlights[0], { mode: 'reading', pdfRects: [], sourceBlockId: 'old-block' })
  Object.assign(legacy.notes[0], { anchor: { mode: 'reading', pdfRects: [] } })
  assert.doesNotThrow(() => validateBackupRecords(legacy))
  assert.equal(noteForReader(legacy.notes[0], legacy.highlights[0]).highlightId, 'mark')
})
