export type ReaderTheme = 'system' | 'light' | 'dark'
export type ReadingMood = 'printed-ink' | 'warm-paper' | 'night-study'
export type PdfFitMode = 'fit-width' | 'fit-page' | 'custom'

export type ReaderPreferences = {
  readerTheme: ReaderTheme
  readingMood: ReadingMood
  pdfFitMode: PdfFitMode
  pdfZoom: number
  readerSidebarOpen: boolean
}

export type ReaderPreferencesUpdate = Partial<ReaderPreferences>

export type ReaderPreferencesResponse = {
  preferences: ReaderPreferences
}
