import { validPdfRect, isTextHighlight } from '../../../local/annotations'
import { nextRevision, list, addBookItem, request, transaction } from '../../../local/library'
import type { CreateHighlightSelection, HighlightColor, ReaderHighlight } from './highlight.types'
import type { ReaderNote } from '../notes/note.types'

export class HighlightsApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function getBookHighlights(userBookId: string, { signal }: {signal?: AbortSignal} = {}) {
  const marks = await list<ReaderHighlight>('highlights')
  signal?.throwIfAborted()
  return marks.filter(mark => mark.userBookId === userBookId && isTextHighlight(mark))
}

export async function createHighlight(userBookId: string, selection: CreateHighlightSelection, color: HighlightColor) {
  const { text, mode, pageStart, pageEnd, chapterId, sourceBlockId, startOffset, endOffset } = selection
  const pdfRects = selection.boundingRects.flatMap(rect =>
    rect.coordinateSpace === 'pdf-page' && rect.pageNumber !== null &&
    validPdfRect(rect) && pageStart !== null && pageEnd !== null && rect.pageNumber >= pageStart && rect.pageNumber <= pageEnd
      ? [{ pageNumber: rect.pageNumber, x: rect.x, y: rect.y, width: rect.width, height: rect.height }]
      : [],
  )
  if (!text.trim() || !pageStart || !pageEnd || pageEnd < pageStart || (mode === 'pdf' && !pdfRects.length)) {
    throw new HighlightsApiError(400, 'Select a valid passage on the page.')
  }
  const time = new Date().toISOString()
  const mark: ReaderHighlight = {
    id: crypto.randomUUID(), userBookId, bookId: userBookId,
    text, mode, pageStart, pageEnd, chapterId, sourceBlockId, startOffset, endOffset,
    color, pdfRects, createdAt: time, updatedAt: time,
  }
  await addBookItem('highlights', userBookId, mark)
  return mark
}

export async function deleteHighlight(userBookId: string, id: string, expectedUpdatedAt: string) {
  await transaction(['notes', 'highlights'], 'readwrite', async tx => {
    const marks = tx.objectStore('highlights')
    const mark: ReaderHighlight | undefined = await request(marks.get(id))
    if (mark?.userBookId !== userBookId || !isTextHighlight(mark)) return
    if (mark.updatedAt !== expectedUpdatedAt) throw new HighlightsApiError(409, 'This highlight changed. Reload before deleting it.')
    const notes = tx.objectStore('notes')
    const all: ReaderNote[] = await request(notes.getAll())
    for (const note of all.filter(item => item.highlightId === id)) {
      await request(notes.put({
        ...note, updatedAt: nextRevision(note.updatedAt), quote: note.quote || mark.text || null, highlightId: null, context: 'passage', pageStart: mark.pageStart, pageEnd: mark.pageEnd,
        anchor: { mode: mark.mode, sourceBlockId: mark.sourceBlockId, startOffset: mark.startOffset,
          endOffset: mark.endOffset, pdfRects: mark.pdfRects },
      }))
    }
    await request(marks.delete(id))
  })
}

export async function recolorHighlight(existing: ReaderHighlight, color: HighlightColor) {
  return transaction(['highlights'], 'readwrite', async tx => {
    const store = tx.objectStore('highlights')
    const current: ReaderHighlight | undefined = await request(store.get(existing.id))
    if (!current || !isTextHighlight(current) || current.userBookId !== existing.userBookId || current.updatedAt !== existing.updatedAt) {
      throw new HighlightsApiError(409, 'This highlight changed. Reload before changing its color.')
    }
    await request(store.put({ ...current, color, updatedAt: nextRevision(current.updatedAt) }))
  })
}
