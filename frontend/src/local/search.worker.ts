import { isTextHighlight, noteForReader } from './annotations'
import { transaction, request } from './library'
import type { ReaderNote } from '../features/reader/notes/note.types'
import type { ReaderHighlight } from '../features/reader/highlights/highlight.types'

export type SearchEntry = { id: string; bookId: string; text: string; page?: number | null }

function normalize(text: string) {
  return text.normalize('NFKC').toLocaleLowerCase().replace(/[\u0640\u064b-\u065f\u0670]/g, '')
}

self.onmessage = async ({ data }: MessageEvent<{ query: string; entries: SearchEntry[] }>) => {
  const term = normalize(data.query.trim())
  if (!term) { self.postMessage([]); return }
  try {
    const [notes, marks] = await transaction(['notes', 'highlights'], 'readonly', tx => Promise.all([
      request<(ReaderNote & { userBookId: string })[]>(tx.objectStore('notes').getAll()),
      request<ReaderHighlight[]>(tx.objectStore('highlights').getAll()),
    ]))
    const byId = new Map(marks.map(mark => [mark.id, mark]))
    for (const row of notes) {
      const note = noteForReader(row, row.highlightId ? byId.get(row.highlightId) : undefined)
      data.entries.push({ id: note.id, bookId: note.userBookId,
        text: [note.content, note.quote].filter(Boolean).join(' · '), page: note.pageStart })
    }
    for (const mark of marks.filter(isTextHighlight)) data.entries.push({ id: mark.id, bookId: mark.userBookId, text: mark.text, page: mark.pageStart })
  } catch {
    self.postMessage(null)
    return
  }
  const hits: SearchEntry[] = []
  for (const entry of data.entries) {
    if (!normalize(entry.text).includes(term)) continue
    hits.push(entry)
  }
  self.postMessage(hits)
}
