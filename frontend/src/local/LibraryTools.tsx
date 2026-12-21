import type { RefObject } from 'react'
import { Search, Settings2, Plus, X, Download, Upload, Check, BookOpen, NotebookPen } from 'lucide-react'
import { SophiaMark } from '../components/ShelfArt'
import { themes } from '../theme'
import { useReaderPreferences } from '../features/reader/preferences'
import { useEffect, useState } from 'react'
import type { LibraryBook } from '../books'
import type { SearchEntry as Hit } from './search.worker'
import { navigate } from '../routing/navigation'
import { exportLibrary, restoreLibrary, undoRestore } from './backup'
import { desktop, type Records } from './desktop'
import { Updates } from './Updates'

const button = 'inline-flex items-center gap-2 rounded-lg border border-sophia-border px-3 py-2 text-sm'

export function LibraryTools({
  books,
  settings,
}: {
  books: LibraryBook[]
  settings: RefObject<HTMLDialogElement | null>
}) {
  const { preferences, updatePreferences, error } = useReaderPreferences()
  const [searchError, setSearchError] = useState('')
  const [searchDone, setSearchDone] = useState(false)
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(50)
  const [hits, setHits] = useState<Hit[]>([])
  const [status, setStatus] = useState('')
  const [operation, setOperation] = useState<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  const [recovery, setRecovery] = useState<'undo' | 'redo' | null>(null)
  useEffect(() => {
    void desktop<{ redo: boolean | null }>({ op: 'read', names: [] }).then(
      ({ redo }) => setRecovery(redo === null ? null : redo ? 'redo' : 'undo'),
      () => {},
    )
  }, [])
  useEffect(() => {
    let cancelled = false
    let worker: Worker | undefined
    const term = query.trim()
    if (!term) return
    const timer = setTimeout(async () => {
      try {
        const entries = books.map((book) => ({
          id: book.userBookId,
          bookId: book.userBookId,
          text: [book.title, book.author].filter(Boolean).join(' · '),
        }))
        const { records } = await desktop<{ records: Records }>({ op: 'read', names: ['notes', 'highlights'] })
        if (cancelled) return
        worker = new Worker(new URL('./search.worker.ts', import.meta.url), { type: 'module' })
        worker.onmessage = ({ data }: MessageEvent<Hit[] | null>) => {
          if (!cancelled) {
            if (data) {
              setHits(data)
              setSearchDone(true)
            } else setSearchError('Search could not read the library.')
          }
          worker?.terminate()
        }
        worker.onerror = () => {
          if (!cancelled) setSearchError('Search is unavailable.')
        }
        worker.postMessage({ query: term, entries, ...records })
      } catch {
        if (!cancelled) setSearchError('Search could not read the library.')
      }
    }, 120)
    return () => {
      cancelled = true
      clearTimeout(timer)
      worker?.terminate()
    }
  }, [books, query])

  async function run(action: (signal: AbortSignal) => Promise<void>, reload = false, cancellable = true) {
    const controller = new AbortController()
    if (cancellable) setOperation(controller)
    setBusy(true)
    setStatus('')
    try {
      await action(controller.signal)
      if (reload) location.reload()
      else setStatus('Backup saved.')
    } catch (error) {
      setStatus(
        controller.signal.aborted
          ? 'Operation cancelled.'
          : error instanceof Error
            ? error.message
            : 'The library operation failed.',
      )
    } finally {
      setBusy(false)
      setOperation(null)
    }
  }

  return (
    <header className="shelf-top">
      <div className="shelf-wrap shelf-nav">
        <div className="shelf-brand">
          <SophiaMark />
          Sophia
        </div>
        <div
          className="shelf-search"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setQuery('')
          }}
        >
          <Search size={18} />
          <input
            type="search"
            autoComplete="off"
            placeholder="Search books, notes and quotations"
            aria-label="Search library"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setHits([])
              setSearchError('')
              setSearchDone(false)
              setLimit(50)
            }}
          />
          {query.trim() && (
            <>
              <button aria-label="Close search" className="search-dismiss" onClick={() => setQuery('')} />
              <div className="shelf-results">
                <ul>
                  {hits.slice(0, limit).map((hit) => (
                    <li key={hit.id}>
                      <button
                        onClick={() =>
                          navigate(
                            `/reader/${hit.bookId}${hit.id !== hit.bookId ? `?item=${encodeURIComponent(hit.id)}&page=${hit.page ?? 1}` : ''}`,
                          )
                        }
                      >
                        {hit.id === hit.bookId ? <BookOpen size={17} /> : <NotebookPen size={17} />}
                        <span dir="auto">
                          {hit.text.slice(0, 180)}
                          {hit.page ? ` · Page ${hit.page}` : ''}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                {!hits.length && (
                  <p role="status">
                    {searchDone ? 'No matching books, notes or quotations.' : searchError || 'Searching…'}
                  </p>
                )}
                {hits.length > limit && (
                  <button className={button} onClick={() => setLimit(limit + 50)}>
                    Show more results
                  </button>
                )}
              </div>
            </>
          )}
        </div>
        <div className="shelf-actions">
          <button className="shelf-primary" onClick={() => navigate('/upload')}>
            <Plus size={18} />
            Import Book
          </button>
          <button
            className="settings-trigger"
            aria-label="Library settings"
            title="Library settings"
            onClick={() => settings.current?.showModal()}
          >
            <Settings2 size={21} />
          </button>
        </div>
      </div>
      <dialog
        ref={settings}
        className="shelf-dialog"
        aria-labelledby="settings-title"
        onCancel={(event) => {
          if (busy) event.preventDefault()
        }}
      >
        <div className="flex items-center justify-between">
          <h2 id="settings-title">Library settings</h2>
          <button
            className="settings-trigger"
            disabled={busy}
            aria-label="Close settings"
            onClick={() => settings.current?.close()}
          >
            <X size={19} />
          </button>
        </div>
        <h3>Reading mood</h3>
        <div className="mood-previews">
          {themes.map((theme) => (
            <button
              key={theme.id}
              data-mood={theme.id}
              aria-pressed={preferences.readingMood === theme.id}
              onClick={() => updatePreferences({ readingMood: theme.id })}
            >
              <span aria-hidden="true">Aa{preferences.readingMood === theme.id && <Check size={15} />}</span>
              {theme.label}
            </button>
          ))}
        </div>
        {error && <p role="alert">{error}</p>}
        <h3>Backup and restore</h3>
        <p>
          Save a backup on another drive to protect your books and notes.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button className={button} disabled={busy} onClick={() => void run(exportLibrary)}>
            <Download size={16} />
            Back up library
          </button>
          <button className={button} disabled={busy} onClick={() => void run(restoreLibrary, true)}>
            <Upload size={16} /> Restore library
          </button>
          {operation && (
            <button className={button} onClick={() => operation.abort()}>
              Cancel operation
            </button>
          )}
          {recovery && (
            <button
              className={button}
              disabled={busy}
              onClick={() => {
                if (confirm('Switch libraries? Your current library will be kept until the next restore.'))
                  void run(undoRestore, true, false)
              }}
            >
              {recovery === 'redo' ? 'Redo restore' : 'Undo restore'}
            </button>
          )}
        </div>
        <p role="status" className="text-sm text-sophia-text-muted">
          {busy ? 'Working with your library…' : status}
        </p>
        <Updates blocked={busy} />
      </dialog>
    </header>
  )
}
