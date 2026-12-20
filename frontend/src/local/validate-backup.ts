import { validPdfRect } from './annotations.ts'
import { isHighlightColorId, themes } from '../theme.ts'
import { PDF_FIT_MODES, READER_THEMES, READING_FONT_FAMILIES, READING_FONT_SIZES,
  READING_LINE_HEIGHTS, READING_CONTENT_WIDTHS, PDF_ZOOM_OPTIONS } from '../features/reader/preferences/reader-preferences.defaults.ts'

type Row = { id: string; [key: string]: unknown }
const text = (value: unknown): value is string => typeof value === 'string'
const optional = (value: unknown) => value == null || text(value)
const numeric = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const page = (value: unknown) => numeric(value) && Number.isInteger(value) && value > 0
const date = (value: unknown) => text(value) && Number.isFinite(Date.parse(value))

const bookId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
function preferences(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const p = value as Record<string, unknown>
  return themes.some(theme => theme.id === p.readingMood) &&
    READER_THEMES.some(theme => theme.value === p.readerTheme) &&
    (p.readerMode === 'reading' || p.readerMode === 'pdf') &&
    PDF_FIT_MODES.some(mode => mode.value === p.pdfFitMode) && PDF_ZOOM_OPTIONS.some(v => v === p.pdfZoom) &&
    typeof p.readerSidebarOpen === 'boolean' && READING_FONT_SIZES.some(v => v === p.readingFontSize) &&
    READING_FONT_FAMILIES.some(font => font.value === p.readingFontFamily) &&
    READING_LINE_HEIGHTS.some(v => v === p.readingLineHeight) &&
    READING_CONTENT_WIDTHS.some(v => v.value === p.readingContentWidth)
}

function validAnchor(value: unknown) {
  if (value == null) return true
  if (typeof value !== 'object') return false
  const anchor = value as Record<string, unknown>
  return (anchor.mode === 'reading' || anchor.mode === 'pdf') && optional(anchor.sourceBlockId) &&
    Array.isArray(anchor.pdfRects) && anchor.pdfRects.every(validPdfRect)
}

export function validateBackupRecords(records: Record<string, Row[]>) {
  const books = new Set(records.books.map(book => book.id))
  const marks = new Map(records.highlights.map(highlight => [highlight.id, highlight.userBookId]))
  const valid = records.books.every(book =>
      bookId.test(book.id) && (book.lastOpenedAt == null || date(book.lastOpenedAt)) &&
      (book.pageCount == null || page(book.pageCount)) && text(book.title) && text(book.language) && optional(book.author) &&
      book.userBookId === book.id && book.bookId === book.id && date(book.addedAt) && page(book.currentPage) &&
      numeric(book.progressPercent) && book.progressPercent >= 0 && book.progressPercent <= 100 &&
      (book.direction == null || book.direction === 'rtl' || book.direction === 'ltr')) &&
    records.highlights.every(mark => text(mark.userBookId) && books.has(mark.userBookId) && text(mark.text) &&
      (mark.mode === 'pdf' || mark.mode === 'reading') && isHighlightColorId(mark.color) && page(mark.pageStart) && page(mark.pageEnd) &&
      date(mark.createdAt) && date(mark.updatedAt) && Array.isArray(mark.pdfRects) &&
      mark.bookId === mark.userBookId && Number(mark.pageEnd) >= Number(mark.pageStart) &&
      (mark.graphical == null || typeof mark.graphical === 'boolean') &&
      (mark.graphical ? mark.mode === 'pdf' : Boolean(mark.text.trim())) &&
      (mark.mode !== 'pdf' || mark.pdfRects.length > 0) &&
      mark.pdfRects.every(rect => validPdfRect(rect) && rect.pageNumber >= Number(mark.pageStart) && rect.pageNumber <= Number(mark.pageEnd))) &&
    records.notes.every(note => text(note.userBookId) && books.has(note.userBookId) && text(note.content) &&
      (note.pageStart == null || page(note.pageStart)) && (note.pageEnd == null || page(note.pageEnd)) &&
      validAnchor(note.anchor) && optional(note.chapterTitle) && optional(note.quote) && (note.highlightId == null || (text(note.highlightId) && marks.get(note.highlightId) === note.userBookId)) &&
      date(note.createdAt) && date(note.updatedAt)) &&
    records.bookmarks.every(mark => text(mark.bookId) && books.has(mark.bookId) && page(mark.page) && mark.id === mark.bookId + '-' + mark.page) &&
    // Old settings and imported files are opaque, backup-only data.
    records.settings.every(setting => setting.id === 'music' ||
      (setting.id === 'reader' && preferences(setting.preferences)))
  if (!valid) throw new Error('The backup contains inconsistent library records.')
}
