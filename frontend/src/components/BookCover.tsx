import { BookOpen } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { LibraryBook } from '../books'
import { bookCover, forgetCover } from '../local/covers'

export function BookCover({ book }: { book: LibraryBook }) {
  const id = book.mediaId ?? book.userBookId
  const [src, setSrc] = useState<string | null>()
  const [retry, setRetry] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    let url: string | undefined
    setSrc(undefined)
    void bookCover(id, undefined, controller.signal).then(
      (blob) => {
        if (controller.signal.aborted) return
        url = URL.createObjectURL(blob)
        setSrc(url)
      },
      () => {
        if (!controller.signal.aborted) setSrc(null)
      },
    )
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [id, retry])
  return (
    <span className="shelf-cover">
      {src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => {
            if (retry) setSrc(null)
            else
              void forgetCover(id)
                .catch(() => {})
                .finally(() => setRetry(true))
          }}
        />
      ) : src === null ? (
        <span className="cover-error">
          <BookOpen size={30} />
          Cover unavailable
        </span>
      ) : (
        <span className="cover-loading" aria-label="Loading cover" />
      )}
    </span>
  )
}
