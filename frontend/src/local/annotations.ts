import type { ReaderHighlight } from '../features/reader/highlights/highlight.types'
import type { ReaderNote } from '../features/reader/notes/note.types'

export function validPdfRect(rect: { pageNumber: number | null; x: number; y: number; width: number; height: number }) {
  return rect && rect.pageNumber !== null && Number.isInteger(rect.pageNumber) && rect.pageNumber > 0 &&
    [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) &&
    rect.x >= 0 && rect.y >= 0 && rect.width > 0 && rect.height > 0
}

// Earlier libraries can contain hand-drawn marks with a typed quotation.
// Keep their raw records for backup, but never treat them as selected text.
export function isTextHighlight(mark: { text: string; graphical?: boolean }) {
  return !mark.graphical && Boolean(mark.text.trim())
}

export function noteForReader<T extends ReaderNote>(note: T, mark?: ReaderHighlight): T {
  if (!note.highlightId || (mark && isTextHighlight(mark))) return note
  return {
    ...note,
    context: 'page',
    highlightId: null,
    quote: note.quote || mark?.text || null,
    pageStart: mark?.pageStart ?? note.pageStart,
    pageEnd: mark?.pageEnd ?? note.pageEnd,
  }
}
