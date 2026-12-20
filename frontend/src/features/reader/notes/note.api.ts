import { validPdfRect, isTextHighlight, noteForReader } from '../../../local/annotations'
import { nextRevision, request, transaction } from '../../../local/library'
import type { ReaderHighlight } from '../highlights/highlight.types'
import { MAX_NOTE_CONTENT_LENGTH, type CreateNoteInput, type ReaderNote } from './note.types'

type StoredNote = ReaderNote & { userBookId: string }
export class NotesApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function validate(content: string) {
  if (!content.trim() || content.length > MAX_NOTE_CONTENT_LENGTH) {
    throw new NotesApiError(400, 'Enter a note within the character limit.')
  }
}

export async function getBookNotes(userBookId: string, { signal }: {signal?: AbortSignal} = {}) {
  return transaction(['notes', 'highlights'], 'readonly', async tx => {
    const notes: StoredNote[] = await request(tx.objectStore('notes').getAll())
    signal?.throwIfAborted()
    const bookNotes = notes.filter(note => note.userBookId === userBookId)
    const visible = await Promise.all(bookNotes.map(async note => {
      if (!note.highlightId) return note
      const mark: ReaderHighlight | undefined = await request(tx.objectStore('highlights').get(note.highlightId))
      return noteForReader(note, mark)
    }))
    return visible.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  })
}

export async function getBookNote(userBookId: string, id: string) {
  const note = (await getBookNotes(userBookId)).find(item => item.id === id)
  if (!note) throw new NotesApiError(404, 'This note is unavailable.')
  return note
}

export async function createNote(userBookId: string, { content, source }: CreateNoteInput) {
  validate(content)
  return transaction(['books','notes','highlights'], 'readwrite', async tx => {
    if (!await request(tx.objectStore('books').getKey(userBookId))) throw new NotesApiError(404, 'This book has been removed.')
    const time = new Date().toISOString()
    const note: StoredNote = {
      id: crypto.randomUUID(), userBookId, type: 'margin_note', context: source.kind,
      content, quote: null, highlightId: null, pageStart: null, pageEnd: null,
      chapterId: null, chapterTitle: null, createdAt: time, updatedAt: time,
    }
    if (source.kind === 'highlight') {
      const mark: ReaderHighlight | undefined = await request(tx.objectStore('highlights').get(source.highlightId))
      if (!mark || mark.userBookId !== userBookId || !isTextHighlight(mark)) throw new NotesApiError(404, 'This highlight is unavailable.')
      Object.assign(note, {
        highlightId: mark.id, quote: mark.text, pageStart: mark.pageStart, pageEnd: mark.pageEnd,
        chapterId: mark.chapterId, chapterTitle: source.chapterTitle,
      })
    } else if (source.kind === 'passage') {
      const { quote, pageStart, pageEnd, anchor, chapterId, chapterTitle } = source
      const pdfRects = anchor.pdfRects.filter(validPdfRect)
      if (!quote.trim() || (anchor.mode === 'pdf' && !pdfRects.length)) {
        throw new NotesApiError(400, 'Select text before attaching a passage note.')
      }
      Object.assign(note, { quote, pageStart, pageEnd, anchor: { ...anchor, pdfRects }, chapterId, chapterTitle })
    } else if (source.kind === 'page') {
      note.pageStart = note.pageEnd = source.pageNumber
    } else if (source.kind === 'chapter') {
      Object.assign(note, { chapterId: source.chapterId, chapterTitle: source.chapterTitle, pageStart: source.pageStart })
    }
    await request(tx.objectStore('notes').add(note))
    return note
  })
}

export async function updateNote(userBookId: string, id: string, content: string, expectedUpdatedAt?: string) {
  validate(content)
  return transaction(['notes', 'highlights'], 'readwrite', async tx => {
    const store = tx.objectStore('notes')
    const note: StoredNote | undefined = await request(store.get(id))
    if (!note || note.userBookId !== userBookId) throw new NotesApiError(404, 'This note is unavailable.')
    if (expectedUpdatedAt && note.updatedAt !== expectedUpdatedAt) {
      throw new NotesApiError(409, 'This note changed in another tab. Reopen it before editing.')
    }
    const updated = { ...note, content, updatedAt: nextRevision(note.updatedAt) }
    await request(store.put(updated))
    if (!updated.highlightId) return updated
    return noteForReader(updated, await request(tx.objectStore('highlights').get(updated.highlightId)))
  })
}

export async function deleteNote(userBookId: string, id: string, expectedUpdatedAt: string) {
  await transaction(['notes'], 'readwrite', async tx => {
    const store = tx.objectStore('notes')
    const note: StoredNote | undefined = await request(store.get(id))
    if (note?.userBookId !== userBookId) return
    if (note.updatedAt !== expectedUpdatedAt) throw new NotesApiError(409, 'This note changed. Reload before deleting it.')
    await request(store.delete(id))
  })
}
