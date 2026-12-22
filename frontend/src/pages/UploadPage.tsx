import './upload.css'
import { listen } from '@tauri-apps/api/event'
import {
  ArrowLeft,
  BookOpen,
  BookPlus,
  FileText,
  FolderOpen,
  HardDrive,
  Highlighter,
  Languages,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { uploadBook } from '../books'
import { suggestDetails, titleFromFileName, type DetailSource } from '../local/book-details'
import { previewSelection } from '../local/book-preview'
import { desktop, type Selection } from '../local/desktop'
import { navigate } from '../routing/navigation'

type UploadStatus = 'idle' | 'uploading'
type FieldName = 'title' | 'author' | 'language'
type Sources = Record<FieldName, DetailSource | null>
type Preview = { state: 'none' | 'reading' | 'ready' | 'failed'; cover: string | null; pages: number | null }

const DEFAULT_LANGUAGE = 'und'
const NO_SOURCES: Sources = { title: null, author: null, language: null }
const NO_PREVIEW: Preview = { state: 'none', cover: null, pages: null }
const SOURCE_LABEL: Record<DetailSource, string> = { pdf: 'Found in the PDF', file: 'From the file name' }

function formatFileSize(size: number): string {
  if (size < 1024 * 1024) {
    return `${Math.max(1, Math.round(size / 1024))} KB`
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function validatePdfFile(file: Selection): string | null {
  return file.name.toLowerCase().endsWith('.pdf') ? null : 'Choose a PDF book to add to Sophia.'
}

function ImportArt() {
  const star = 'M0-6C.7-1.9 1.9-.7 6 0 1.9.7.7 1.9 0 6-.7 1.9-1.9.7-6 0-1.9-.7-.7-1.9 0-6Z'

  return (
    <svg className="import-art" viewBox="0 0 240 176" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M54.5 141.9A80 80 0 1 1 195.2 123.4" opacity="0.55" />
        <g className="sheet">
          <path
            d="M101 32h27l13 13v41a3 3 0 0 1-3 3h-37a3 3 0 0 1-3-3V35a3 3 0 0 1 3-3Z"
            fill="var(--sophia-surface)"
          />
          <path d="M128 32v10a3 3 0 0 0 3 3h10" />
          <path d="M107 58h26M107 67h26M107 76h15" opacity="0.7" />
        </g>
        <path d="M120 100v6M114 102l6 6 6-6" opacity="0.6" strokeWidth="1.6" />
        <path
          d="M120 122c-16-12-42-14-66-8v48c24-6 50-4 66 8 16-12 42-14 66-8v-48c-24-6-50-4-66 8Z"
          fill="currentColor"
          fillOpacity="0.09"
        />
        <path d="M120 122v48" />
        <path d="M66 127c14-3 30-2 42 4M66 139c14-3 30-2 42 4M174 127c-14-3-30-2-42 4M174 139c-14-3-30-2-42 4" opacity="0.5" strokeWidth="1.6" />
      </g>
      <g fill="currentColor">
        {['translate(70 58)', 'translate(172 46) scale(0.85)', 'translate(186 92) scale(0.6)', 'translate(56 98) scale(0.5)'].map(
          (place, index) => (
            <g key={place} transform={place}>
              <path className="star" d={star} style={{ animationDelay: `${index * -0.9}s` }} />
            </g>
          ),
        )}
        <circle cx="204" cy="66" r="2.2" opacity="0.8" />
      </g>
    </svg>
  )
}

function Field({ icon: Icon, label, source, children }: { icon: LucideIcon; label: string; source: DetailSource | null; children: ReactNode }) {
  return (
    <label className="grid gap-2 text-sm font-semibold text-sophia-text">
      <span className="flex items-center gap-2">
        <Icon className="size-4 text-sophia-primary" aria-hidden="true" />
        {label}
      </span>
      {children}
      <span className="flex min-h-4 items-center gap-1.5 text-xs font-normal text-sophia-text-muted">
        {source ? (
          <>
            <Sparkles className="size-3 text-sophia-primary" aria-hidden="true" />
            {SOURCE_LABEL[source]}
          </>
        ) : null}
      </span>
    </label>
  )
}

const PROMISES: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: ShieldCheck, title: 'Your original stays untouched', text: 'Sophia reads from its own copy.' },
  { icon: HardDrive, title: 'Kept on this computer', text: 'No account and nothing uploaded.' },
  { icon: Highlighter, title: 'Ready for your notes', text: 'Highlight passages as you read.' },
]

export function UploadPage() {
  const [selectedFile, setSelectedFile] = useState<Selection | null>(null)
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [language, setLanguage] = useState(DEFAULT_LANGUAGE)
  const [sources, setSources] = useState<Sources>(NO_SOURCES)
  const [preview, setPreview] = useState<Preview>(NO_PREVIEW)
  const [dragActive, setDragActive] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<UploadStatus>('idle')
  // A field the reader typed in is theirs. Suggestions only fill the rest.
  const edited = useRef<Record<FieldName, boolean>>({ title: false, author: false, language: false })
  const run = useRef(0)
  const coverUrl = useRef<string | null>(null)

  const showCover = useCallback((next: Preview) => {
    if (coverUrl.current && coverUrl.current !== next.cover) URL.revokeObjectURL(coverUrl.current)
    coverUrl.current = next.cover
    setPreview(next)
  }, [])

  useEffect(() => () => {
    run.current++
    if (coverUrl.current) URL.revokeObjectURL(coverUrl.current)
  }, [])

  const suggest = useCallback((field: FieldName, value: string, source: DetailSource | null) => {
    if (edited.current[field]) return
    if (field === 'title') setTitle(value)
    else if (field === 'author') setAuthor(value)
    else setLanguage(value)
    setSources((current) => ({ ...current, [field]: source }))
  }, [])

  const chooseFile = useCallback((file: Selection | undefined) => {
    if (!file || status === 'uploading') {
      return
    }

    const validationError = validatePdfFile(file)
    const current = ++run.current

    setStatus('idle')

    if (validationError) {
      setSelectedFile(null)
      showCover(NO_PREVIEW)
      setError(validationError)
      return
    }

    setSelectedFile(file)
    setError(null)
    showCover({ state: 'reading', cover: null, pages: null })
    suggest('title', titleFromFileName(file.name), 'file')
    suggest('author', '', null)
    suggest('language', DEFAULT_LANGUAGE, null)

    previewSelection(file)
      .then((found) => {
        if (current !== run.current) return
        const details = suggestDetails({ fileName: file.name, title: found.title, author: found.author })
        suggest('title', details.title.value, details.title.source)
        if (details.author) suggest('author', details.author.value, details.author.source)
        if (found.language) suggest('language', found.language, 'pdf')
        showCover({ state: 'ready', cover: found.cover ? URL.createObjectURL(found.cover) : null, pages: found.pageCount })
      })
      .catch(() => {
        if (current === run.current) showCover({ state: 'failed', cover: null, pages: null })
      })
  }, [status, showCover, suggest])

  async function browse() {
    try {
      const file = await desktop<Selection | null>({ op: 'choose' })
      if (file) chooseFile(file)
    } catch (failure) { setError(String(failure)) }
  }

  useEffect(() => {
    const off = [
      listen<{ Ok?: Selection; Err?: string }>('pdf-drop', ({ payload }) => {
        setDragActive(false)
        if (payload.Err) setError(payload.Err)
        else chooseFile(payload.Ok)
      }),
      listen('tauri://drag-enter', () => setDragActive(true)),
      listen('tauri://drag-leave', () => setDragActive(false)),
    ]
    return () => { off.forEach((stop) => void stop.then((end) => end())) }
  }, [chooseFile])

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragActive(true)
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
      return
    }

    setDragActive(false)
  }

  function handleDropzoneKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Enter' && event.key !== ' ') {
      return
    }

    event.preventDefault()
    void browse()
  }

  function edit(field: FieldName, value: string) {
    edited.current[field] = field === 'language' ? true : value !== ''
    if (field === 'title') setTitle(value)
    else if (field === 'author') setAuthor(value)
    else setLanguage(value)
    setSources((current) => ({ ...current, [field]: null }))
  }

  function removeSelectedFile() {
    if (status === 'uploading') {
      return
    }

    run.current++
    setSelectedFile(null)
    showCover(NO_PREVIEW)
    setError(null)
    suggest('title', '', null)
    suggest('author', '', null)
    suggest('language', DEFAULT_LANGUAGE, null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!selectedFile) {
      setError('Choose a PDF book before adding it to your library.')
      return
    }

    const validationError = validatePdfFile(selectedFile)

    if (validationError) {
      setError(validationError)
      return
    }

    setStatus('uploading')
    setError(null)

    try {
      const response = await uploadBook({
        file: selectedFile,
        title,
        author,
        language,
      })

      navigate(`/reader/${response.book.userBookId}`)
    } catch (requestError) {
      setStatus('idle')
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Sophia could not add this book right now.',
      )
    }
  }

  const isUploading = status === 'uploading'
  const canUpload = Boolean(selectedFile) && !isUploading
  const reading = preview.state === 'reading'
  const guidance = !selectedFile
    ? 'Sophia fills these in when you choose a PDF.'
    : reading
      ? 'Reading the title and author from your PDF…'
      : 'Check the details. You can change them at any time.'

  return (
    <main className="import-page min-h-svh bg-sophia-bg text-sophia-text">
      <div className="import-portrait" aria-hidden="true" />
      <div className="mx-auto w-full max-w-[1120px] px-5 py-8 sm:px-8 lg:py-10">
        <a
          className="group inline-flex min-h-9 items-center gap-2 rounded-full border border-sophia-border py-1.5 pr-4 pl-3 text-sm font-semibold text-sophia-text no-underline transition-colors hover:border-sophia-primary hover:text-sophia-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-sophia-primary"
          href="/library"
          onClick={(event) => {
            event.preventDefault()
            navigate('/library')
          }}
        >
          <ArrowLeft className="size-4 text-sophia-primary transition-transform group-hover:-translate-x-0.5 rtl:-scale-x-100" aria-hidden="true" />
          Back to library
        </a>

        <header className="mt-8 grid max-w-[600px] gap-3 lg:mt-10">
          <p className="printed-gold m-0 flex items-center gap-2 text-xs leading-none font-bold tracking-[0.08em] uppercase">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Personal library
          </p>
          <h1 className="m-0 text-4xl leading-tight font-semibold tracking-normal text-balance text-sophia-text sm:text-5xl">
            Add a book to your shelf
          </h1>
          <p className="m-0 max-w-[520px] text-base leading-7 text-sophia-text-muted">
            Choose a PDF and Sophia prepares it for reading, with its cover, title and author.
          </p>
        </header>

        <form
          className="mt-9 grid gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-stretch"
          onSubmit={handleSubmit}
        >
          {selectedFile ? (
            <section className="import-stage" data-filled="true" data-active={dragActive} aria-label="Chosen book">
              <div className="grid w-full max-w-[400px] justify-items-center gap-5">
                <div className="import-cover" key={selectedFile.token}>
                  {preview.cover ? (
                    <img src={preview.cover} alt={`First page of ${title || selectedFile.name}`} />
                  ) : (
                    <div className="import-cover-blank" data-reading={reading}>
                      {reading ? null : <FileText className="size-10" strokeWidth={1.4} aria-hidden="true" />}
                    </div>
                  )}
                </div>
                <div className="grid justify-items-center gap-2.5">
                  <p className="m-0 text-base leading-snug font-semibold break-all text-sophia-text" dir="auto">
                    {selectedFile.name}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2" role="status" aria-live="polite">
                    <span className="import-chip">{formatFileSize(selectedFile.size)}</span>
                    {preview.pages ? (
                      <span className="import-chip">{preview.pages} {preview.pages === 1 ? 'page' : 'pages'}</span>
                    ) : null}
                    {reading ? (
                      <span className="import-chip">
                        <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
                        Reading
                      </span>
                    ) : null}
                    {preview.state === 'failed' ? <span className="import-chip">No preview</span> : null}
                  </div>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-sophia-border px-3.5 text-sm font-semibold text-sophia-text hover:border-sophia-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-sophia-primary disabled:cursor-not-allowed disabled:opacity-60"
                    type="button"
                    disabled={isUploading}
                    onClick={() => void browse()}
                  >
                    <RefreshCw className="size-3.5 text-sophia-primary" aria-hidden="true" />
                    Choose another
                  </button>
                  <button
                    className="inline-flex min-h-9 items-center gap-2 rounded-lg px-3.5 text-sm font-semibold text-sophia-text-muted hover:text-sophia-text focus:outline-none focus-visible:ring-2 focus-visible:ring-sophia-primary disabled:cursor-not-allowed disabled:opacity-60"
                    type="button"
                    disabled={isUploading}
                    onClick={removeSelectedFile}
                  >
                    <X className="size-3.5" aria-hidden="true" />
                    Remove
                  </button>
                </div>
              </div>
            </section>
          ) : (
            <div
              className="import-stage"
              data-active={dragActive}
              role="button"
              tabIndex={0}
              aria-label="Choose a PDF book to import"
              onClick={() => void browse()}
              onDragLeave={handleDragLeave}
              onDragOver={handleDragOver}
              onKeyDown={handleDropzoneKeyDown}
            >
              <div className="grid max-w-[380px] justify-items-center gap-5">
                <ImportArt />
                <div className="grid gap-1.5">
                  <p className="m-0 text-xl font-semibold text-sophia-text">
                    {dragActive ? 'Let go to add it' : 'Drop a PDF here'}
                  </p>
                  <p className="m-0 text-sm leading-6 text-sophia-text-muted">
                    or pick one from your computer
                  </p>
                </div>
                <span className="import-browse">
                  <FolderOpen className="size-4" aria-hidden="true" />
                  Browse files
                </span>
                <p className="m-0 text-xs font-semibold tracking-[0.08em] text-sophia-text-muted uppercase">
                  PDF files
                </p>
              </div>
            </div>
          )}

          <section
            className="grid content-start gap-5 rounded-[1.25rem] border border-sophia-border bg-sophia-surface p-5 shadow-[0_18px_50px_rgb(0_0_0_/_14%)] sm:p-7"
            aria-labelledby="details-heading"
          >
            <div className="grid gap-1.5">
              <h2 id="details-heading" className="m-0 text-xl font-semibold text-sophia-text">
                Book details
              </h2>
              <p className="m-0 text-sm leading-6 text-sophia-text-muted" aria-live="polite">
                {guidance}
              </p>
            </div>

            <div className="grid gap-4">
              <Field icon={BookOpen} label="Title" source={sources.title}>
                <input
                  className="import-field"
                  name="title"
                  type="text"
                  dir="auto"
                  placeholder="The name on the cover"
                  value={title}
                  onChange={(event) => edit('title', event.target.value)}
                />
              </Field>

              <Field icon={UserRound} label="Author" source={sources.author}>
                <input
                  className="import-field"
                  name="author"
                  type="text"
                  dir="auto"
                  placeholder="Optional"
                  value={author}
                  onChange={(event) => edit('author', event.target.value)}
                />
              </Field>

              <div className="sm:max-w-[280px]">
                <Field icon={Languages} label="Language" source={sources.language}>
                  <select
                    className="import-field"
                    name="language"
                    value={language}
                    onChange={(event) => edit('language', event.target.value)}
                  >
                    <option value="und">Automatic</option>
                    <option value="en">English</option>
                    <option value="fr">French</option>
                    <option value="ar">Arabic</option>
                  </select>
                </Field>
              </div>
            </div>

            {error ? (
              <p className="m-0 rounded-lg border border-sophia-border bg-sophia-bg px-4 py-3 text-sm text-sophia-accent" role="alert">
                {error}
              </p>
            ) : null}

            <div className="flex flex-col gap-3 border-t border-sophia-border pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="m-0 text-sm text-sophia-text-muted" role="status" aria-live="polite">
                {isUploading ? 'Adding this book to your library…' : 'Your book opens as soon as it is added.'}
              </p>
              <button
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-sophia-primary px-5 font-bold text-sophia-bg transition-[filter,opacity] hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-sophia-accent focus-visible:ring-offset-2 focus-visible:ring-offset-sophia-surface disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:brightness-100"
                type="submit"
                disabled={!canUpload}
              >
                {isUploading ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <BookPlus className="size-4" aria-hidden="true" />
                )}
                {isUploading ? 'Adding…' : 'Add to library'}
              </button>
            </div>
          </section>
        </form>

        <ul className="mt-8 grid list-none gap-4 p-0 sm:grid-cols-3">
          {PROMISES.map(({ icon: Icon, title: heading, text }) => (
            <li key={heading} className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full border border-sophia-border text-sophia-primary">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <span className="grid gap-0.5">
                <span className="text-sm font-semibold text-sophia-text">{heading}</span>
                <span className="text-sm leading-5 text-sophia-text-muted">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </main>
  )
}
