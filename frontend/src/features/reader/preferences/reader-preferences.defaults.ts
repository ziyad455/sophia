import type {
  PdfFitMode,
  ReaderPreferences,
  ReaderTheme,
  ReadingMood,
} from './reader-preferences.types'

export const READER_THEMES: Array<{ value: ReaderTheme; label: string }> = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

export const READING_MOODS: Array<{
  value: ReadingMood
  label: string
  pageColor: string
  inkColor: string
}> = [
  {
    value: 'printed-ink',
    label: 'Printed Ink',
    pageColor: '#efe1c7',
    inkColor: '#071019',
  },
  {
    value: 'warm-paper',
    label: 'Warm Paper',
    pageColor: '#fff8ed',
    inkColor: '#2b2118',
  },
  {
    value: 'night-study',
    label: 'Night Study',
    pageColor: '#202020',
    inkColor: '#ede7dd',
  },
]

export const PDF_FIT_MODES: Array<{ value: PdfFitMode; label: string }> = [
  { value: 'fit-width', label: 'Fit width' },
  { value: 'fit-page', label: 'Fit page' },
  { value: 'custom', label: 'Custom zoom' },
]

export const PDF_ZOOM_OPTIONS = [50, 75, 100, 125, 150, 175, 200]

export const DEFAULT_READER_PREFERENCES: ReaderPreferences = {
  readerTheme: 'system',
  readingMood: 'warm-paper',
  pdfFitMode: 'fit-width',
  pdfZoom: 100,
  readerSidebarOpen: false,
}

export function getReaderThemeClass(theme: ReaderTheme): string {
  return `reader-theme-${theme}`
}

export function getReadingMoodClass(mood: ReadingMood): string {
  return `reader-mood-${mood}`
}
