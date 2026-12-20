import type {
  HighlightColor,
  ReaderHighlight,
} from './highlight.types'
import {
  getHighlightColorForeground,
  getHighlightColorLabel,
  getHighlightColorValue,
  getPdfHighlightColorValue,
} from '../../../theme'

export function highlightColorValue(color: HighlightColor): string {
  return getHighlightColorValue(color)
}

export function pdfHighlightColorValue(color: HighlightColor): string {
  return getPdfHighlightColorValue(color)
}

export function highlightColorForeground(color: HighlightColor): string {
  return getHighlightColorForeground(color)
}

export function highlightColorLabel(color: HighlightColor): string {
  return getHighlightColorLabel(color)
}

export function sortHighlights(highlights: ReaderHighlight[]): ReaderHighlight[] {
  return [...highlights].sort((left, right) =>
    left.pageStart - right.pageStart ||
    (left.startOffset ?? Number.MAX_SAFE_INTEGER) -
      (right.startOffset ?? Number.MAX_SAFE_INTEGER) ||
    left.createdAt.localeCompare(right.createdAt) ||
    left.id.localeCompare(right.id),
  )
}

export function isStructurallyUnresolved(highlight: ReaderHighlight): boolean {
  return highlight.mode !== 'pdf' || highlight.pdfRects.length === 0
}
