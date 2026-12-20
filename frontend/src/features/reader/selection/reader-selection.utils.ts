import type { ReaderChapter } from '../../../books'
import { findChapterForPage, sortChapters } from '../reader.utils'
import type {
  PdfSelectionData,
  ReaderSelectionCaptureResult,
} from './reader-selection.types'

export const MAX_READER_SELECTION_CHARACTERS = 5_000

type SelectionIdentity = {
  userBookId: string
  bookId: string
}

type PdfSelectionInput = SelectionIdentity & {
  data: PdfSelectionData | null
  chapters: ReaderChapter[]
}

export function normalizeReaderSelectionText(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function validateSelectionText(text: string): ReaderSelectionCaptureResult | null {
  if (!text) {
    return { status: 'empty' }
  }

  if (text.length > MAX_READER_SELECTION_CHARACTERS) {
    return {
      status: 'invalid',
      message: `Select a shorter passage (up to ${MAX_READER_SELECTION_CHARACTERS.toLocaleString()} characters).`,
    }
  }

  return null
}

function findChapterForRange(
  chapters: ReaderChapter[],
  pageStart: number,
  pageEnd: number,
): ReaderChapter | null {
  const sortedChapters = sortChapters(chapters)
  const startChapter = findChapterForPage(sortedChapters, pageStart)
  const endChapter = findChapterForPage(sortedChapters, pageEnd)

  return startChapter && endChapter && startChapter.id === endChapter.id
    ? startChapter
    : null
}

export function createPdfSelection({
  data,
  userBookId,
  bookId,
  chapters,
}: PdfSelectionInput): ReaderSelectionCaptureResult {
  if (!data) {
    return { status: 'empty' }
  }

  const text = normalizeReaderSelectionText(data.text)
  const invalidResult = validateSelectionText(text)

  if (invalidResult) {
    return invalidResult
  }

  const chapter = findChapterForRange(chapters, data.pageStart, data.pageEnd)

  return {
    status: 'valid',
    selection: {
      text,
      mode: 'pdf',
      userBookId,
      bookId,
      pageStart: data.pageStart,
      pageEnd: data.pageEnd,
      chapterId: chapter?.id ?? null,
      chapterTitle: chapter?.title ?? null,
      startOffset: data.startOffset,
      endOffset: data.endOffset,
      sourceBlockId: null,
      boundingRects: data.boundingRects.map((rect) => ({
        ...rect,
        coordinateSpace: 'pdf-page' as const,
      })),
      createdAt: new Date().toISOString(),
    },
  }
}
