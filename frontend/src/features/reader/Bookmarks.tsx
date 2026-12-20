import { Bookmark, BookmarkCheck, ChevronDown } from 'lucide-react'
import { useEffect, useState } from 'react'
import { list, addBookItem, remove } from '../../local/library'

type SavedBookmark = { id: string; bookId: string; page: number }
type Props = { bookId: string; page: number; onNavigate: (page: number) => void }

export function Bookmarks({ bookId, page, onNavigate }: Props) {
  const [items, setItems] = useState<SavedBookmark[]>([])
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const id = `${bookId}-${page}`
  const saved = items.some((item) => item.id === id)

  useEffect(() => {
    let active = true
    void list<SavedBookmark>('bookmarks').then(
      (rows) => {
        if (!active) return
        setItems(rows.filter((item) => item.bookId === bookId))
        setBusy(false)
      },
      () => {
        if (active) setError('Bookmarks could not be loaded. Reload to try again.')
      },
    )
    return () => {
      active = false
    }
  }, [bookId])

  async function toggle() {
    const bookmark = { id, bookId, page }
    setBusy(true)
    setError('')
    try {
      if (saved) await remove('bookmarks', id)
      else await addBookItem('bookmarks', bookId, bookmark)
      setItems((current) => (saved ? current.filter((item) => item.id !== id) : [...current, bookmark]))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The bookmark could not be updated.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => void toggle()}
        aria-pressed={saved}
        aria-label={saved ? 'Remove bookmark' : 'Bookmark page'}
        title={saved ? 'Remove bookmark' : 'Bookmark page'}
        className="grid size-9 shrink-0 place-items-center rounded-md text-sophia-text-muted hover:bg-sophia-bg"
      >
        {saved ? <BookmarkCheck className="size-5 text-sophia-primary" /> : <Bookmark className="size-5" />}
      </button>
      {items.length > 0 && (
        <span className="bookmark-picker" title="Go to bookmark">
          <ChevronDown aria-hidden="true" className="hidden" />
          <select
            className="max-w-24 rounded-md bg-sophia-surface text-xs"
            aria-label="Go to bookmark"
            value=""
            onChange={(event) => {
              if (event.target.value) onNavigate(Number(event.target.value))
            }}
          >
            <option value="">Bookmarks</option>
            {[...items]
              .sort((a, b) => a.page - b.page)
              .map((item) => (
                <option key={item.id} value={item.page}>
                  Page {item.page}
                </option>
              ))}
          </select>
        </span>
      )}
      {error && <span role="alert">{error}</span>}
    </>
  )
}
