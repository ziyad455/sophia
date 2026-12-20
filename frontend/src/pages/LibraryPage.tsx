import './library.css'
import { ArrowRight, Ellipsis, Pencil, Trash2, Plus } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu'
import { BookCover } from '../components/BookCover'
import { ShelfArt } from '../components/ShelfArt'
import { deleteBook } from '../books/api'
import { LibraryTools } from '../local/LibraryTools'
import { useRef, useEffect, useState, type FormEvent } from 'react'
import { listBooks, updateBookMetadata, type LibraryBook } from '../books'
import { navigate } from '../routing/navigation'

function openReader(book: LibraryBook) {
  navigate(`/reader/${book.userBookId}`)
}

function BookCard({
  book,
  onEdit,
  onDelete,
}: {
  book: LibraryBook
  onEdit: (book: LibraryBook) => void
  onDelete: (book: LibraryBook) => void
}) {
  return (
    <article className="shelf-item">
      <button className="book-open" onClick={() => openReader(book)} aria-label={`Open ${book.title}`}>
        <BookCover book={book} />
        <span className="book-title" dir="auto" title={book.title}>
          {book.title}
        </span>
        <span className="book-author" dir="auto">
          {book.author || 'Unknown author'}
        </span>
        <progress max={100} value={book.progressPercent} aria-label="Reading progress" />
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger className="book-options" aria-label={`Options for ${book.title}`}>
          <Ellipsis size={19} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="shelf-menu">
          <DropdownMenuItem onClick={() => onEdit(book)}>
            <Pencil /> Edit details
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onDelete(book)}>
            <Trash2 /> Delete book
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </article>
  )
}

function ContinueReading({ book }: { book: LibraryBook }) {
  return (
    <section className="continue" aria-labelledby="continue-label">
      <ShelfArt />
      <button className="resume-cover" onClick={() => openReader(book)} aria-label={`Resume ${book.title}`}>
        <BookCover book={book} />
      </button>
      <div className="resume-info">
        <h2 id="continue-label">Continue Reading</h2>
        <h3 dir="auto">{book.title}</h3>
        <p dir="auto">{book.author || 'Unknown author'}</p>
        <div className="resume-progress">
          <progress max={100} value={book.progressPercent} aria-label="Reading progress" />
          <span>
            Page {book.currentPage}
            {book.pageCount ? ` of ${book.pageCount}` : ''} · {Math.round(book.progressPercent)}%
          </span>
        </div>
        <button className="shelf-primary" onClick={() => openReader(book)}>
          Resume reading <ArrowRight size={16} />
        </button>
      </div>
    </section>
  )
}

function MetadataEditDialog({
  book,
  onCancel,
  onSaved,
}: {
  book: LibraryBook
  onCancel: () => void
  onSaved: (book: LibraryBook) => void
}) {
  const [title, setTitle] = useState(book.title)
  const [author, setAuthor] = useState(book.author ?? '')
  const [language, setLanguage] = useState(book.language || 'en')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const nextTitle = title.trim()
    const nextAuthor = author.trim()
    const nextLanguage = language.trim().toLowerCase()

    if (!nextTitle || !nextLanguage) {
      setError('Please check the book details.')
      return
    }

    setSaving(true)
    setError(null)

    try {
      const response = await updateBookMetadata(book.userBookId, {
        title: nextTitle,
        author: nextAuthor || null,
        language: nextLanguage,
      })

      onSaved(response.book)
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : 'We could not update this book right now.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <dialog
      className="shelf-dialog"
      aria-labelledby="edit-book-title"
      ref={(node) => {
        if (node && !node.open) node.showModal()
      }}
      onCancel={(event) => {
        if (saving) event.preventDefault()
        else onCancel()
      }}
    >
      <h2 id="edit-book-title">Edit book details</h2>
      <form className="grid gap-4" onSubmit={handleSubmit}>
        <label className="grid gap-2 text-sm font-semibold text-sophia-text">
          Title
          <input
            className="min-h-11 rounded-lg border border-sophia-border bg-sophia-bg px-3 text-base font-normal text-sophia-text outline-none focus:border-sophia-primary"
            maxLength={300}
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            required
          />
        </label>

        <label className="grid gap-2 text-sm font-semibold text-sophia-text">
          Author
          <input
            className="min-h-11 rounded-lg border border-sophia-border bg-sophia-bg px-3 text-base font-normal text-sophia-text outline-none focus:border-sophia-primary"
            maxLength={255}
            type="text"
            value={author}
            onChange={(event) => setAuthor(event.target.value)}
            placeholder="Unknown author"
          />
        </label>

        <label className="grid gap-2 text-sm font-semibold text-sophia-text">
          Language
          <select
            className="min-h-11 rounded-lg border border-sophia-border bg-sophia-bg px-3 text-base font-normal text-sophia-text outline-none focus:border-sophia-primary"
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
          >
            <option value="und">Automatic</option>
            <option value="en">English</option>
            <option value="fr">French</option>
            <option value="ar">Arabic</option>
            <option value="es">Spanish</option>
          </select>
        </label>

        {error ? (
          <p className="m-0 rounded-lg border border-sophia-border bg-sophia-bg px-4 py-3 text-sm text-sophia-primary">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-3 border-t border-sophia-border pt-5 sm:flex-row sm:justify-end">
          <button
            className="min-h-11 rounded-lg border border-sophia-border px-5 text-sm font-semibold text-sophia-text disabled:cursor-not-allowed disabled:opacity-60"
            type="button"
            disabled={saving}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            className="min-h-11 rounded-lg bg-sophia-primary px-5 text-sm font-bold text-sophia-bg disabled:cursor-not-allowed disabled:opacity-60"
            type="submit"
            disabled={saving}
          >
            {saving ? 'Saving...' : 'Save details'}
          </button>
        </div>
      </form>
    </dialog>
  )
}

export function LibraryPage() {
  const settings = useRef<HTMLDialogElement>(null)
  const [deleting, setDeleting] = useState<LibraryBook | null>(null)
  const [removing, setRemoving] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [books, setBooks] = useState<LibraryBook[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [editingBook, setEditingBook] = useState<LibraryBook | null>(null)

  async function loadLibrary(signal?: AbortSignal) {
    setLoading(true)
    setError(false)

    try {
      const response = await listBooks({ signal })
      setBooks(response.books)
    } catch (requestError) {
      if (requestError instanceof DOMException && requestError.name === 'AbortError') {
        return
      }

      setError(true)
    } finally {
      if (!signal?.aborted) {
        setLoading(false)
      }
    }
  }

  useEffect(() => {
    const controller = new AbortController()

    void loadLibrary(controller.signal)

    return () => controller.abort()
  }, [])

  async function removeBook(book: LibraryBook) {
    setRemoving(true)
    try {
      await deleteBook(book.userBookId)
      setBooks((current) => current.filter((item) => item.userBookId !== book.userBookId))
      setDeleting(null)
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : 'Could not remove this book.')
    } finally {
      setRemoving(false)
    }
  }

  function handleBookSaved(updatedBook: LibraryBook) {
    setBooks((currentBooks) =>
      currentBooks.map((book) => (book.userBookId === updatedBook.userBookId ? updatedBook : book)),
    )
    setEditingBook(null)
  }

  const recent = books.find((book) => book.lastOpenedAt)
  return (
    <main className="bookshelf">
      <LibraryTools books={books} settings={settings} />
      <div className="shelf-wrap shelf-content">
        {loading ? (
          <p role="status">Opening your library…</p>
        ) : error ? (
          <div className="shelf-empty">
            <h1>We couldn’t open your library.</h1>
            <button className="shelf-primary" onClick={() => void loadLibrary()}>
              Retry
            </button>
          </div>
        ) : !books.length ? (
          <div className="shelf-empty">
            <ShelfArt book />
            <h1>Your library awaits</h1>
            <p>
              Import your first PDF to start reading, highlighting
              <br className="hidden sm:block" /> and keeping notes in one place.
            </p>
            <button className="shelf-primary" onClick={() => navigate('/upload')}>
              <Plus size={18} />
              Import Book
            </button>
            <button className="restore-link" onClick={() => settings.current?.showModal()}>
              Restore a backup
            </button>
          </div>
        ) : (
          <>
            {recent && <ContinueReading key={recent.userBookId} book={recent} />}
            <div className="shelf-heading">
              <h1>My library</h1>
              <span>
                {books.length} {books.length === 1 ? 'book' : 'books'}
              </span>
            </div>
            <div className="shelf-grid">
              {books.map((book) => (
                <BookCard
                  key={book.userBookId}
                  book={book}
                  onEdit={setEditingBook}
                  onDelete={(item) => {
                    setDeleteError('')
                    setDeleting(item)
                  }}
                />
              ))}
            </div>
          </>
        )}
      </div>
      {deleting && (
        <dialog
          ref={(node) => {
            if (node && !node.open) node.showModal()
          }}
          className="shelf-dialog"
          aria-labelledby="delete-title"
          onCancel={(event) => {
            if (removing) event.preventDefault()
            else setDeleting(null)
          }}
        >
          <h2 id="delete-title">Delete book?</h2>
          <p>
            Remove “{deleting.title}” and its notes, highlights, bookmarks and progress from this library?
            Your original PDF will stay untouched.
          </p>
          {deleteError && <p role="alert">{deleteError}</p>}
          <div className="flex justify-end gap-3">
            <button className="settings-trigger" disabled={removing} onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button
              className="shelf-primary danger"
              disabled={removing}
              onClick={() => void removeBook(deleting)}
            >
              Delete book
            </button>
          </div>
        </dialog>
      )}
      {editingBook && (
        <MetadataEditDialog
          book={editingBook}
          onCancel={() => setEditingBook(null)}
          onSaved={handleBookSaved}
        />
      )}
    </main>
  )
}
