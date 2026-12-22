import { desktop, pdfSource } from '../local/desktop'
import { get, list, request, transaction } from '../local/library'
import type {
  LibraryBook,
  ReaderDataResponse,
  UpdateBookMetadataPayload,
  UpdateReadingProgressPayload,
  UploadBookPayload,
} from './types'

type StoredBook = LibraryBook & { id: string; mediaId?: string; direction?: 'ltr' | 'rtl' }
type Options = { signal?: AbortSignal }

async function find(id: string) {
  const book = await get<StoredBook>('books', id)
  if (!book) throw new Error('This book is not in your library.')
  return book
}

export async function changeBook(id: string, changes: Partial<StoredBook>) {
  return transaction(['books'], 'readwrite', async (tx) => {
    const store = tx.objectStore('books')
    const book = await request<StoredBook | undefined>(store.get(id))
    if (!book) throw new Error('This book is not in your library.')
    const next = { ...book, ...changes }
    await request(store.put(next))
    return next
  })
}

export async function listBooks({ signal }: Options = {}) {
  const books = await list<StoredBook>('books')
  signal?.throwIfAborted()
  return {
    books: books.sort((a, b) => (b.lastOpenedAt ?? b.addedAt).localeCompare(a.lastOpenedAt ?? a.addedAt)),
  }
}

export async function uploadBook({ file, title, author, language }: UploadBookPayload) {
  const id = crypto.randomUUID()
  const book: StoredBook = {
    id,
    userBookId: id,
    bookId: id,
    title: title?.trim() || file.name.replace(/\.pdf$/i, ''),
    author: author?.trim() || null,
    language: language || 'und',
    pageCount: null,
    addedAt: new Date().toISOString(),
    lastOpenedAt: null,
    currentPage: 1,
    progressPercent: 0,
  }
  return { book: await desktop<StoredBook>({ op: 'import', book, token: file.token }) }
}

export async function updateBookMetadata(id: string, input: UpdateBookMetadataPayload) {
  return { book: await changeBook(id, input) }
}

export async function getReaderData(id: string): Promise<ReaderDataResponse> {
  const book = await changeBook(id, { lastOpenedAt: new Date().toISOString() })
  return { book: { ...book, currentChapter: null }, chapters: [] }
}

export async function fetchBookPdfSource(id: string, { signal }: Options = {}) {
  const book = await find(id)
  signal?.throwIfAborted()
  return pdfSource(book.mediaId ?? id)
}

export async function getReadingProgress(id: string, { signal }: Options = {}) {
  const book = await find(id)
  signal?.throwIfAborted()
  return {
    progress: {
      userBookId: id,
      currentPage: book.currentPage,
      currentChapterId: null,
      progressPercent: book.progressPercent,
      lastReadAt: book.lastOpenedAt,
      updatedAt: book.lastOpenedAt,
    },
  }
}

export async function updateReadingProgress(id: string, update: UpdateReadingProgressPayload) {
  const changes: Partial<StoredBook> = { lastOpenedAt: new Date().toISOString() }
  if (update.currentPage !== undefined) changes.currentPage = update.currentPage
  if (update.progressPercent !== undefined) changes.progressPercent = update.progressPercent
  await changeBook(id, changes)
  return getReadingProgress(id)
}

// Delete only this managed copy. A recovery snapshot or another book may share it.
export async function deleteBook(id: string) {
  await transaction(
    ['books', 'notes', 'highlights', 'bookmarks'],
    'readwrite',
    async (tx) => {
      const books = tx.objectStore('books')
      const book: StoredBook | undefined = await request(books.get(id))
      if (!book) throw new Error('Book already removed. Reload the library.')
      for (const name of ['notes', 'highlights', 'bookmarks'] as const) {
        const store = tx.objectStore(name)
        const rows: { id: string; userBookId?: string; bookId?: string }[] = await request(store.getAll())
        for (const row of rows) {
          if ((name === 'bookmarks' ? row.bookId : row.userBookId) === id) await request(store.delete(row.id))
        }
      }
      await request(books.delete(id))
    },
  )
}
