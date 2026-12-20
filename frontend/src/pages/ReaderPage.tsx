import './reader.css'
import type { PdfDocumentObject } from '@embedpdf/models'
import { bookCover } from '../local/covers'
import { recolorHighlight } from '../features/reader/highlights/highlight.api'
import { changeBook } from '../books/api'
import { exportMarkdown } from '../local/markdown'
import { Bookmarks } from '../features/reader/Bookmarks'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ZoomMode } from '@embedpdf/plugin-zoom/react'
import {
  fetchBookPdfBlob,
  getReadingContent,
  getReaderData,
  type ReadingContentResponse,
  type ReaderChapter,
  type UpdateReadingProgressPayload,
} from '../books'
import { navigate } from '../routing/navigation'
import {
  PDFViewer,
  type PDFViewerHandle,
  type PDFViewerPageOverlayProps,
  type PDFViewerTextSelectionData,
  type PDFViewerZoomLevel,
} from '../components/ui/pdf-viewer'
import { PortalContainerProvider } from '../components/ui/portal-container'
import { ReaderFullscreenToggle } from '../features/reader/ReaderFullscreenToggle'
import { ReaderHeader } from '../features/reader/ReaderHeader'
import { ReaderSidebar } from '../features/reader/ReaderSidebar'
import { ReaderMobileChapters } from '../features/reader/ReaderMobileChapters'
import { ReaderModeToggle } from '../features/reader/ReaderModeToggle'
import {
  PdfHighlightsOverlay,
  isStructurallyUnresolved,
  useHighlights,
  type HighlightColor,
  type HighlightPreview,
  type ReaderHighlight,
} from '../features/reader/highlights'
import {
  HighlightNoteActions,
  NoteEditor,
  highlightSource,
  passageSourceFromSelection,
  useNotes,
  type NoteEditorState,
  type ReaderNote,
} from '../features/reader/notes'
import {
  AnnotationPanel,
  AnnotationsTrigger,
  useAnnotationsPanel,
  type OpenAnnotationsOptions,
} from '../features/reader/annotations'
import {
  ReflowedReadingMode,
  type ReflowedReadingModeHandle,
} from '../features/reader/ReflowedReadingMode'
import { findChapterForPage, sortChapters } from '../features/reader/reader.utils'
import type { ReaderState } from '../features/reader/reader.types'
import { useReadingProgress } from '../features/reader/use-reading-progress'
import { useReaderFullscreen } from '../features/reader/use-reader-fullscreen'
import {
  ReaderSelectionToolbar,
  createPdfSelection,
  useReaderSelection,
  type ReaderSelection,
  type ReaderSelectionCaptureResult,
} from '../features/reader/selection'
import {
  ReaderPreferencesPanel,
  getReadingMoodClass,
  type ReaderMode,
  useReaderPreferences,
} from '../features/reader/preferences'
import { PdfReadingMoodFilters } from '../features/reader/preferences/PdfReadingMoodFilters'
import {
  HIGHLIGHT_COLORS,
  getDefaultHighlightColor,
} from '../theme'

type ReaderPageProps = {
  userBookId: string
}

type PdfState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; blobUrl: string; sourceBytes: number }
  | { status: 'error'; message: string }

type ReadingContentState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; data: ReadingContentResponse }
  | { status: 'unavailable' }
  | { status: 'error'; message: string }

function reportPdfFailure(stage: string, error: unknown) {
  if (import.meta.env.DEV) {
    console.error(`[Sophia reader] ${stage}`, error)
  }
}

function clampReaderPage(pageNumber: number, pageCount: number | null): number {
  const safePage = Number.isInteger(pageNumber) ? Math.max(1, pageNumber) : 1

  return pageCount && pageCount > 0 ? Math.min(safePage, pageCount) : safePage
}

function createProgressPayload(
  pageNumber: number,
  pageCount: number | null,
  chapters: ReaderChapter[],
): UpdateReadingProgressPayload {
  const currentPage = clampReaderPage(pageNumber, pageCount)
  const currentChapter = findChapterForPage(sortChapters(chapters), currentPage)
  const progressPercent = pageCount && pageCount > 0
    ? Math.min(100, Math.max(0, Math.round((currentPage / pageCount) * 1_000) / 10))
    : 0

  return {
    currentPage,
    currentChapterId: currentChapter?.id ?? null,
    progressPercent,
  }
}

function getSelectionPreviewKey(selection: ReaderSelection): string {
  const pdfAnchor = selection.mode === 'pdf'
    ? selection.boundingRects.map((rect) => [
        rect.pageNumber,
        rect.x,
        rect.y,
        rect.width,
        rect.height,
      ])
    : null

  return JSON.stringify([
    selection.mode,
    selection.userBookId,
    selection.bookId,
    selection.text,
    selection.pageStart,
    selection.pageEnd,
    selection.sourceBlockId,
    selection.startOffset,
    selection.endOffset,
    pdfAnchor,
  ])
}

function mostlyArabic(pages: { text: string }[]) {
  let sample = ''
  for (const page of pages) {
    sample += page.text.slice(0, 2000 - sample.length)
    if (sample.length >= 2000) break
  }
  return (sample.match(/\p{Script=Arabic}/gu) ?? []).length > (sample.match(/\p{Script=Latin}/gu) ?? []).length
}

export function ReaderPage({ userBookId }: ReaderPageProps) {
  const [toolbarTarget, setToolbarTarget] = useState<HTMLDivElement | null>(null)
  const [readerState, setReaderState] = useState<ReaderState>({ status: 'loading' })
  const [pdfState, setPdfState] = useState<PdfState>({ status: 'idle' })
  const [pdfLoadRequested, setPdfLoadRequested] = useState(false)
  const [pdfLoadAttempt, setPdfLoadAttempt] = useState(0)
  const [isPdfPageRendered, setIsPdfPageRendered] = useState(false)
  const [readingContentState, setReadingContentState] =
    useState<ReadingContentState>({ status: 'idle' })
  const [readingContentRequested, setReadingContentRequested] = useState(false)
  // A different book's reflow choice must never block opening a scan.
  const readerMode: ReaderMode = readingContentRequested ? 'reading' : 'pdf'
  const [readingContentLoadAttempt, setReadingContentLoadAttempt] = useState(0)
  const [currentPage, setCurrentPage] = useState(1)
  const [viewerPageCount, setViewerPageCount] = useState<number | null>(null)
  const [chapterDrawerOpen, setChapterDrawerOpen] = useState(false)
  const [noteEditorState, setNoteEditorState] =
    useState<NoteEditorState | null>(null)
  const [activeHighlightId, setActiveHighlightId] = useState<string | null>(null)
  const [activeHighlightActionId, setActiveHighlightActionId] =
    useState<string | null>(null)
  const [highlightNotice, setHighlightNotice] = useState<string | null>(null)
  const {
    isOpen: annotationsPanelOpen,
    activeTab: annotationsPanelTab,
    selectedNoteId: annotationsPanelNoteId,
    openPanel: openAnnotationsPanel,
    closePanel: closeAnnotationsPanel,
    selectTab: selectAnnotationsTab,
    selectNote: selectAnnotationNote,
  } = useAnnotationsPanel()
  const viewerRef = useRef<PDFViewerHandle>(null)
  const reflowedReaderRef = useRef<ReflowedReadingModeHandle>(null)
  const blobUrlRef = useRef<string | null>(null)
  const pendingPdfPageRef = useRef<number | null>(null)
  const currentPageRef = useRef(1)
  const pageChangeVersionRef = useRef(0)
  const progressAppliedRef = useRef(false)
  const progressReadyToSaveRef = useRef(false)
  const previewSelectionKeyRef = useRef<string | null>(null)
  const {
    preferences,
    loading: preferencesLoading,
    saving: preferencesSaving,
    error: preferencesError,
    updatePreferences,
    resetPreferences,
  } = useReaderPreferences()
  const highlightColors = HIGHLIGHT_COLORS
  const defaultHighlightColor = getDefaultHighlightColor()
  const [previewColor, setPreviewColor] =
    useState<HighlightColor>(defaultHighlightColor)
  const {
    loadState: progressLoadState,
    queueSave: queueProgressSave,
    flush: flushProgress,
    saveError: progressSaveError,
  } = useReadingProgress({
    enabled: readerState.status === 'ready',
    userBookId,
  })
  const selectionBookId = readerState.status === 'ready'
    ? readerState.data.book.bookId
    : null
  const readerChapters = useMemo(
    () => readerState.status === 'ready'
      ? sortChapters(readerState.data.chapters)
      : [],
    [readerState],
  )
  const clearNativeReaderSelection = useCallback(() => {
    window.getSelection()?.removeAllRanges()
    viewerRef.current?.clearTextSelection()
  }, [])
  const {
    selection,
    selectionError,
    captureSelection: captureReaderSelection,
    clearSelection: clearReaderSelection,
    dismissSelectionError,
    reportSelectionError: reportReaderSelectionError,
  } = useReaderSelection({
    mode: readerMode,
    userBookId,
    bookId: selectionBookId,
    clearNativeSelection: clearNativeReaderSelection,
  })
  const captureSelection = useCallback((result: ReaderSelectionCaptureResult) => {
    if (result.status === 'valid') {
      const selectionKey = getSelectionPreviewKey(result.selection)

      if (previewSelectionKeyRef.current !== selectionKey) {
        previewSelectionKeyRef.current = selectionKey
        setPreviewColor(defaultHighlightColor)
      }
    } else {
      previewSelectionKeyRef.current = null
      setPreviewColor(defaultHighlightColor)
    }

    captureReaderSelection(result)
  }, [captureReaderSelection, defaultHighlightColor])
  const clearSelection = useCallback(() => {
    previewSelectionKeyRef.current = null
    setPreviewColor(defaultHighlightColor)
    clearReaderSelection()
  }, [clearReaderSelection, defaultHighlightColor])
  const handleFullscreenChange = useCallback(() => {
    if (selection || selectionError) {
      clearSelection()
    }
  }, [clearSelection, selection, selectionError])
  const {
    readerRootRef,
    readerElement,
    isSupported: fullscreenSupported,
    isFullscreen,
    error: fullscreenError,
    clearError: clearFullscreenError,
    enterFullscreen,
  } = useReaderFullscreen({
    onFullscreenChange: handleFullscreenChange,
  })
  const reportSelectionError = useCallback((message: string) => {
    previewSelectionKeyRef.current = null
    setPreviewColor(defaultHighlightColor)
    reportReaderSelectionError(message)
  }, [defaultHighlightColor, reportReaderSelectionError])
  const highlightPreview = useMemo<HighlightPreview | null>(
    () => selection
      ? { selection, color: previewColor, temporary: true }
      : null,
    [previewColor, selection],
  )
  const {
    highlights,
    loading: highlightsLoading,
    loadError: highlightsLoadError,
    mutationError: highlightMutationError,
    saving: highlightSaving,
    deletingIds: deletingHighlightIds,
    createHighlight: saveHighlight,
    deleteHighlight: removeHighlight,
    refreshHighlights,
    clearMutationError: clearHighlightMutationError,
  } = useHighlights({
    enabled: readerState.status === 'ready',
    userBookId,
  })
  const {
    notes,
    loading: notesLoading,
    loadError: notesLoadError,
    mutationError: noteMutationError,
    saving: noteSaving,
    updatingIds: updatingNoteIds,
    deletingIds: deletingNoteIds,
    createNote: saveNote,
    updateNote: saveNoteUpdate,
    deleteNote: removeNote,
    refreshNotes,
    clearMutationError: clearNoteMutationError,
    notesForHighlight,
  } = useNotes({
    enabled: readerState.status === 'ready',
    userBookId,
  })
  const activeActionHighlight = activeHighlightActionId
    ? highlights.find((highlight) => highlight.id === activeHighlightActionId) ?? null
    : null
  const noteEditorSaving = noteEditorState?.mode === 'edit'
    ? updatingNoteIds.has(noteEditorState.note.id)
    : noteSaving

  useEffect(() => {
    if (!activeHighlightId) {
      return
    }

    const timeout = window.setTimeout(() => setActiveHighlightId(null), 2_000)

    return () => window.clearTimeout(timeout)
  }, [activeHighlightId])

  useEffect(() => {
    if (!highlightNotice) {
      return
    }

    const timeout = window.setTimeout(() => setHighlightNotice(null), 5_000)

    return () => window.clearTimeout(timeout)
  }, [highlightNotice])

  useEffect(() => {
    if (!fullscreenError) {
      return
    }

    const timeout = window.setTimeout(clearFullscreenError, 5_000)

    return () => window.clearTimeout(timeout)
  }, [clearFullscreenError, fullscreenError])

  const activateHighlight = useCallback((highlightId: string) => {
    setActiveHighlightId(highlightId)
    setActiveHighlightActionId(highlightId)
  }, [])

  const handleSaveHighlight = useCallback(async () => {
    if (!highlightPreview) {
      return
    }

    clearHighlightMutationError()

    try {
      const savedHighlight = await saveHighlight(
        highlightPreview.selection,
        highlightPreview.color,
      )

      clearSelection()
      setActiveHighlightId(savedHighlight.id)

      if (isStructurallyUnresolved(savedHighlight)) {
        setHighlightNotice(
          'Highlight saved by page. This multi-paragraph passage remains available in Highlights.',
        )
      }
    } catch {
      // The hook exposes a calm retryable error and the selection remains intact.
    }
  }, [
    clearHighlightMutationError,
    clearSelection,
    highlightPreview,
    saveHighlight,
  ])

  const handleAddSelectionNote = useCallback(() => {
    if (!selection) {
      return
    }

    const source = passageSourceFromSelection(selection)

    if (!source) {
      reportSelectionError(
        'This passage does not have a reliable source page. Select it again in the original PDF.',
      )
      return
    }

    setNoteEditorState({ mode: 'create', source })
    clearNoteMutationError()
    clearSelection()
  }, [
    clearNoteMutationError,
    clearSelection,
    reportSelectionError,
    selection,
  ])

  const dismissSelectionToolbarError = useCallback(() => {
    dismissSelectionError()
    clearHighlightMutationError()
  }, [clearHighlightMutationError, dismissSelectionError])

  const pendingRegion = useRef<{ pageNumber: number; x: number; y: number } | undefined>(undefined)
  const manualDirection = useRef(false)
  const [direction, setDirection] = useState<'ltr' | 'rtl'>('ltr')
  const [toolError, setToolError] = useState('')

  const renderPdfHighlights = useCallback(
    (overlayProps: PDFViewerPageOverlayProps) => (
      <PdfHighlightsOverlay
        {...overlayProps}
        highlights={highlights}
        preview={highlightPreview}
        activeHighlightId={activeHighlightId}
        onActivate={activateHighlight}
      />
    ),
    [activateHighlight, activeHighlightId, highlightPreview, highlights],
  )

  useEffect(() => {
    if (!selection && !selectionError) {
      return
    }

    const handleOutsideSelectionPointer = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) {
        return
      }

      if (
        event.target.closest('[data-reader-selection-toolbar]') ||
        event.target.closest('[data-reader-selection-content]') ||
        event.target.closest('[data-pdf-viewer-page]')
      ) {
        return
      }

      clearSelection()
    }

    document.addEventListener('pointerdown', handleOutsideSelectionPointer)

    return () => {
      document.removeEventListener('pointerdown', handleOutsideSelectionPointer)
    }
  }, [clearSelection, selection, selectionError])
  const readerMoodClass = getReadingMoodClass(preferences.readingMood)
  const viewerZoom: PDFViewerZoomLevel =
    preferences.pdfFitMode === 'custom'
      ? preferences.pdfZoom / 100
      : preferences.pdfFitMode === 'fit-page'
        ? ZoomMode.FitPage
        : ZoomMode.FitWidth

  useEffect(() => {
    if (preferencesLoading) {
      return
    }

    setPdfLoadRequested(true)
  }, [preferencesLoading])

  // Load reader data
  useEffect(() => {
    let isMounted = true

    async function loadReader() {
      if (!userBookId) {
        setReaderState({
          status: 'error',
          message: 'We could not find this book in your library.',
        })
        return
      }

      setReaderState({ status: 'loading' })

      try {
        const data = await getReaderData(userBookId)
        if (isMounted) setDirection(data.book.direction ?? (/^ar(?:$|-)/i.test(data.book.language) ? 'rtl' : 'ltr'))

        if (isMounted) {
          setReaderState({ status: 'ready', data })
          const initialPage = clampReaderPage(data.book.currentPage, data.book.pageCount)

          currentPageRef.current = initialPage
          setCurrentPage(initialPage)
          pendingPdfPageRef.current = initialPage
        }
      } catch (error) {
        if (!isMounted) {
          return
        }

        setReaderState({
          status: 'error',
          message:
            error instanceof Error ? error.message : 'We could not open this book right now.',
        })
      }
    }

    void loadReader()

    return () => {
      isMounted = false
    }
  }, [userBookId])

  // Load the PDF blob once reader data is ready
  useEffect(() => {
    if (readerState.status !== 'ready' || !pdfLoadRequested) {
      return
    }

    let isMounted = true
    const controller = new AbortController()
    let createdBlobUrl: string | null = null

    async function loadPdf() {
      setPdfState({ status: 'loading' })
      setIsPdfPageRendered(false)

      try {
        const blob = await fetchBookPdfBlob(userBookId, {
          signal: controller.signal,
        })

        if (!isMounted) {
          return
        }

        const url = URL.createObjectURL(blob)

        createdBlobUrl = url
        blobUrlRef.current = url
        setPdfState({ status: 'ready', blobUrl: url, sourceBytes: blob.size })
      } catch (error) {
        if (!isMounted) {
          return
        }

        // Abort errors are expected on cleanup
        if (error instanceof DOMException && error.name === 'AbortError') {
          return
        }

        reportPdfFailure('Local PDF read failed', error)
        setPdfState({
          status: 'error',
          message: 'Could not open the local PDF. Try again or restore a backup.',
        })
      }
    }

    void loadPdf()

    return () => {
      isMounted = false
      controller.abort()

      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl)

        if (blobUrlRef.current === createdBlobUrl) {
          blobUrlRef.current = null
        }
      }
    }
  }, [pdfLoadAttempt, pdfLoadRequested, readerState, userBookId])

  useEffect(() => {
    if (readerState.status !== 'ready' || !isPdfPageRendered || readingContentRequested ||
      manualDirection.current || readerState.data.book.direction || /^ar(?:$|-)/i.test(readerState.data.book.language)) return
    const controller = new AbortController()
    void viewerRef.current?.extractPages(controller.signal, 3).then(pages => {
      if (!controller.signal.aborted && !manualDirection.current && mostlyArabic(pages)) setDirection('rtl')
    }).catch(() => { /* Text sampling is optional for image-only documents. */ })
    return () => controller.abort()
  }, [readerState, isPdfPageRendered, readingContentRequested])

  useEffect(() => {
    if (readerState.status !== 'ready' || !readingContentRequested || !isPdfPageRendered) {
      return
    }

    let isMounted = true
    const controller = new AbortController()

    async function loadReadingContent() {
      setReadingContentState({ status: 'loading' })

      try {
        const viewer = viewerRef.current
        if (!viewer) throw new Error('Open the Original PDF first.')
        const data = await getReadingContent(userBookId, await viewer.extractPages(controller.signal))

        if (!isMounted) {
          return
        }

        const pages = [
          ...data.unassignedPages,
          ...data.chapters.flatMap((chapter) => chapter.pages),
        ]
        const hasReadableText = pages.some((page) => page.text.trim().length > 0)

        if (!manualDirection.current && hasReadableText && readerState.status === 'ready' && !readerState.data.book.direction &&
          !/^ar(?:$|-)/i.test(readerState.data.book.language)) {
          if (mostlyArabic(pages)) setDirection('rtl')
        }
        setReadingContentState(
          hasReadableText ? { status: 'ready', data } : { status: 'unavailable' },
        )
      } catch (error) {
        if (!isMounted) {
          return
        }

        if (error instanceof DOMException && error.name === 'AbortError') {
          return
        }

        setReadingContentState({
          status: 'error',
          message:
            error instanceof Error
              ? error.message
              : 'We could not prepare the reading view right now.',
        })
      }
    }

    void loadReadingContent()

    return () => {
      isMounted = false
      controller.abort()
    }
  }, [readingContentLoadAttempt, readingContentRequested, readerState, userBookId, isPdfPageRendered])

  useEffect(() => {
    if (
      readerState.status !== 'ready' ||
      progressAppliedRef.current ||
      progressLoadState.status === 'loading'
    ) {
      return
    }

    progressAppliedRef.current = true

    if (progressLoadState.status === 'ready' && pageChangeVersionRef.current === 0) {
      const linkedPage = Number(new URLSearchParams(location.search).get("page"))
      const restoredPage = clampReaderPage(
        linkedPage > 0 ? linkedPage : progressLoadState.progress.currentPage,
        readerState.data.book.pageCount,
      )

      currentPageRef.current = restoredPage
      setCurrentPage(restoredPage)

      if (readerMode === 'pdf') {
        pendingPdfPageRef.current = restoredPage
        viewerRef.current?.scrollToPage(restoredPage, { behavior: 'auto' })
      } else {
        reflowedReaderRef.current?.scrollToPage(restoredPage, 'auto')
      }
    }

    progressReadyToSaveRef.current = true
  }, [readerMode, progressLoadState, readerState])

  // Cleanup blob URL on unmount
  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current)
        blobUrlRef.current = null
      }
    }
  }, [])

  // Callbacks for Extend UI PDFViewer
  const queueCurrentProgress = useCallback(
    (pageNumber: number) => {
      if (readerState.status !== 'ready') {
        return
      }

      queueProgressSave(
        createProgressPayload(
          pageNumber,
          viewerPageCount ?? readerState.data.book.pageCount,
          readerState.data.chapters,
        ),
      )
    },
    [queueProgressSave, readerState, viewerPageCount],
  )

  const handleActivePageChange = useCallback((pageNumber: number) => {
    const normalizedPage = Math.max(1, Math.trunc(pageNumber))
    const pendingPage = pendingPdfPageRef.current

    if (pendingPage !== null && normalizedPage !== pendingPage) {
      return
    }

    if (normalizedPage === pendingPage) {
      pendingPdfPageRef.current = null
    }

    if (normalizedPage === currentPageRef.current) {
      return
    }

    currentPageRef.current = normalizedPage
    pageChangeVersionRef.current += 1
    setCurrentPage(normalizedPage)

    if (
      selection &&
      selection.pageStart !== null &&
      selection.pageEnd !== null &&
      (normalizedPage < selection.pageStart || normalizedPage > selection.pageEnd)
    ) {
      clearSelection()
    }

    if (progressReadyToSaveRef.current) {
      queueCurrentProgress(normalizedPage)
    }
  }, [clearSelection, queueCurrentProgress, selection])

  const handleDocumentLoadSuccess = useCallback(
    (numPages: number, document: PdfDocumentObject) => {
      if (readerState.status === 'ready') {
        void bookCover(readerState.data.book.mediaId ?? userBookId, document).catch(() => {
          // The shelf can retry this optional cache independently.
        })
      }
      setViewerPageCount(numPages)
      const targetPage = pendingPdfPageRef.current ?? currentPage

      window.requestAnimationFrame(() => {
        viewerRef.current?.scrollToPage(targetPage, { behavior: 'auto' })
        window.requestAnimationFrame(() => {
          pendingPdfPageRef.current = null
        })
      })
    },
    [currentPage, readerState, userBookId],
  )

  useEffect(() => {
    if (readerState.status !== 'ready' || !viewerPageCount || readerState.data.book.pageCount === viewerPageCount) return
    void changeBook(userBookId, { pageCount: viewerPageCount }).catch(error => setToolError(error.message))
  }, [viewerPageCount, readerState, userBookId])

  const handleDocumentLoadError = useCallback((error: Error) => {
    reportPdfFailure('PDF document load failed', error)
    setIsPdfPageRendered(false)
    setPdfState({
      status: 'error',
      message: 'The PDF could not be opened. Please try again.',
    })
  }, [])

  const handlePageRenderSuccess = useCallback((_pageNumber: number) => {
    setIsPdfPageRendered(true)
  }, [])

  const handlePageRenderError = useCallback((error: Error, pageNumber: number) => {
    if (pageNumber !== currentPage) {
      return
    }

    reportPdfFailure('PDF page render failed', error)
    setIsPdfPageRendered(false)
    setPdfState({
      status: 'error',
      message: 'The PDF was loaded, but the current page could not be rendered.',
    })
  }, [currentPage])

  const handlePdfTextSelectionChange = useCallback(
    (pdfSelection: PDFViewerTextSelectionData | null) => {
      if (readerState.status !== 'ready') {
        return
      }

      captureSelection(
        createPdfSelection({
          data: pdfSelection,
          userBookId,
          bookId: readerState.data.book.bookId,
          chapters: readerState.data.chapters,
        }),
      )
    },
    [captureSelection, readerState, userBookId],
  )

  const handlePdfTextSelectionError = useCallback(
    (error: Error) => {
      reportPdfFailure('PDF text selection failed', error)
      reportSelectionError('We could not capture that passage. Please try selecting it again.')
    },
    [reportSelectionError],
  )

  const toggleChapterDrawer = useCallback(() => {
    setChapterDrawerOpen((prev) => !prev)
  }, [])

  const closeChapterDrawer = useCallback(() => {
    setChapterDrawerOpen(false)
  }, [])

  const handleThumbnailSidebarOpenChange = useCallback(
    (open: boolean) => {
      updatePreferences({ readerSidebarOpen: open })
    },
    [updatePreferences],
  )

  const handleReaderModeChange = useCallback(
    (mode: ReaderMode) => {
      if (mode === readerMode) {
        return
      }

      clearSelection()

      if (progressReadyToSaveRef.current) {
        queueCurrentProgress(currentPageRef.current)
        void flushProgress()
      }

      if (mode === 'pdf') {
        pendingPdfPageRef.current = currentPageRef.current
        setPdfLoadRequested(true)
        setReadingContentRequested(false)
      } else {
        pendingPdfPageRef.current = null
        setReadingContentRequested(true)
      }
    },
    [
      clearSelection,
      flushProgress,
      readerMode,
      queueCurrentProgress,
    ],
  )

  const handleSelectChapter = useCallback((page: number) => {
    clearSelection()
    if (readerMode === 'pdf') {
      viewerRef.current?.scrollToPage(page)
    } else if (readingContentState.status === 'ready' && (
      readingContentState.data.unassignedPages.some(item => item.pageNumber === page) ||
      readingContentState.data.chapters.some(chapter => chapter.pages.some(item => item.pageNumber === page))
    )) {
      reflowedReaderRef.current?.scrollToPage(page)
    } else {
      handleReaderModeChange('pdf')
      pendingPdfPageRef.current = page
    }
  }, [clearSelection, readerMode, readingContentState, handleReaderModeChange])

  // The PDF stays mounted while reflow is visible. Its load callback won't fire again.
  const pendingReflow = useRef<{ id: string; block: string | null; page: number } | null>(null)
  useEffect(() => {
    if (!isPdfPageRendered) return
    if (readerMode === 'reading') {
      pendingPdfPageRef.current = null
      const target = pendingReflow.current
      if (target && reflowedReaderRef.current) {
        pendingReflow.current = null
        reflowedReaderRef.current.scrollToHighlight(target.id, target.block, target.page)
      }
      return
    }
    pendingReflow.current = null
    const page = pendingPdfPageRef.current
    if (page === null) return
    const frame = requestAnimationFrame(() => {
      const region = pendingRegion.current
      pendingRegion.current = undefined
      if (region?.pageNumber === page) viewerRef.current?.scrollToRegion(page, region)
      else viewerRef.current?.scrollToPage(page, { behavior: 'auto' })
      pendingPdfPageRef.current = null
    })
    return () => cancelAnimationFrame(frame)
  }, [readerMode, isPdfPageRendered, readingContentState.status])

  const handleNavigateHighlight = useCallback((highlight: ReaderHighlight) => {
    clearSelection()
    setActiveHighlightId(highlight.id)

    if (readerMode === 'reading') {
      const restored = reflowedReaderRef.current?.scrollToHighlight(
        highlight.id,
        highlight.sourceBlockId,
        highlight.pageStart,
      ) ?? false

      if (!restored) {
        if (highlight.mode === 'pdf') {
          pendingRegion.current = highlight.pdfRects.find(rect => rect.pageNumber === highlight.pageStart)
          handleReaderModeChange('pdf')
          pendingPdfPageRef.current = highlight.pageStart
        } else {
          setHighlightNotice('This highlight could not be located in the current reading view.')
        }
      }
      return
    }

    if (highlight.mode === 'reading') {
      pendingReflow.current = { id: highlight.id, block: highlight.sourceBlockId, page: highlight.pageStart }
      handleReaderModeChange('reading')
      return
    }
    const region = highlight.pdfRects.find(rect => rect.pageNumber === highlight.pageStart)
    if (region) viewerRef.current?.scrollToRegion(highlight.pageStart, region)
    else viewerRef.current?.scrollToPage(highlight.pageStart)
  }, [clearSelection, handleReaderModeChange, readerMode])

  const handleDeleteHighlight = useCallback(async (highlightId: string) => {
    await removeHighlight(highlightId)
    refreshNotes()

    if (activeHighlightId === highlightId) {
      setActiveHighlightId(null)
    }

    if (activeHighlightActionId === highlightId) {
      setActiveHighlightActionId(null)
    }
  }, [
    activeHighlightActionId,
    activeHighlightId,
    refreshNotes,
    removeHighlight,
  ])

  const handleRetryHighlights = useCallback(() => {
    clearHighlightMutationError()
    refreshHighlights()
  }, [clearHighlightMutationError, refreshHighlights])

  const handleOpenAnnotations = useCallback((
    options: OpenAnnotationsOptions = {},
  ) => {
    clearSelection()
    setActiveHighlightActionId(null)
    openAnnotationsPanel(options)
  }, [clearSelection, openAnnotationsPanel])

  const closeNoteEditor = useCallback(() => {
    setNoteEditorState(null)
    clearNoteMutationError()
  }, [clearNoteMutationError])

  const closeHighlightActions = useCallback(() => {
    setActiveHighlightActionId(null)
  }, [])

  const handleAddPageNote = useCallback(() => {
    clearNoteMutationError()
    setNoteEditorState({
      mode: 'create',
      source: { kind: 'page', pageNumber: currentPage },
    })
  }, [clearNoteMutationError, currentPage])

  const handleAddChapterNote = useCallback(() => {
    const chapter = findChapterForPage(readerChapters, currentPage)

    if (!chapter) {
      return
    }

    clearNoteMutationError()
    setNoteEditorState({
      mode: 'create',
      source: {
        kind: 'chapter',
        chapterId: chapter.id,
        chapterTitle: chapter.title,
        pageStart: chapter.pageStart,
      },
    })
  }, [clearNoteMutationError, currentPage, readerChapters])

  const handleAddBookNote = useCallback(() => {
    clearNoteMutationError()
    setNoteEditorState({ mode: 'create', source: { kind: 'book' } })
  }, [clearNoteMutationError])

  const handleAddNoteToHighlight = useCallback((highlight: ReaderHighlight) => {
    clearNoteMutationError()
    setActiveHighlightActionId(null)
    setNoteEditorState({
      mode: 'create',
      source: highlightSource(highlight, readerChapters),
    })
  }, [clearNoteMutationError, readerChapters])

  const handleAddHighlightNote = useCallback(() => {
    if (activeActionHighlight) {
      handleAddNoteToHighlight(activeActionHighlight)
    }
  }, [activeActionHighlight, handleAddNoteToHighlight])

  const handleOpenHighlightNotes = useCallback(() => {
    if (!activeActionHighlight) {
      return
    }

    const firstNote = notesForHighlight(activeActionHighlight.id)[0]

    handleOpenAnnotations({
      tab: 'notes',
      noteId: firstNote?.id ?? null,
    })
  }, [activeActionHighlight, handleOpenAnnotations, notesForHighlight])

  const handleSaveNote = useCallback(async (content: string) => {
    if (!noteEditorState) {
      return
    }

    clearNoteMutationError()

    if (noteEditorState.mode === 'create') {
      await saveNote({ content, source: noteEditorState.source })
    } else {
      await saveNoteUpdate(noteEditorState.note.id, content, noteEditorState.note.updatedAt)
    }

    setNoteEditorState(null)
  }, [
    clearNoteMutationError,
    noteEditorState,
    saveNote,
    saveNoteUpdate,
  ])

  const handleEditNote = useCallback((note: ReaderNote) => {
    clearNoteMutationError()
    setNoteEditorState({ mode: 'edit', note })
  }, [clearNoteMutationError])

  const handleDeleteNote = useCallback(async (noteId: string) => {
    await removeNote(noteId)
  }, [removeNote])

  const handleRetryNotes = useCallback(() => {
    clearNoteMutationError()
    refreshNotes()
  }, [clearNoteMutationError, refreshNotes])

  const handleNavigateNote = useCallback((note: ReaderNote) => {
    const linkedHighlight = note.highlightId
      ? highlights.find((highlight) => highlight.id === note.highlightId) ?? null
      : null

    clearSelection()
    setActiveHighlightActionId(null)

    if (linkedHighlight) {
      handleNavigateHighlight(linkedHighlight)
      return
    }

    if (note.pageStart === null) {
      return
    }

    if (note.anchor?.mode === 'pdf') {
      const region = note.anchor.pdfRects.find(rect => rect.pageNumber === note.pageStart)
      if (readerMode === 'reading') {
        pendingRegion.current = region
        handleReaderModeChange('pdf')
        pendingPdfPageRef.current = note.pageStart
      } else if (region) viewerRef.current?.scrollToRegion(note.pageStart, region)
      else viewerRef.current?.scrollToPage(note.pageStart)
    } else if (note.anchor?.mode === 'reading') {
      if (readerMode === 'reading') {
        reflowedReaderRef.current?.scrollToHighlight(note.id, note.anchor.sourceBlockId, note.pageStart)
      } else {
        pendingReflow.current = { id: note.id, block: note.anchor.sourceBlockId, page: note.pageStart }
        handleReaderModeChange('reading')
      }
    } else {
      handleSelectChapter(note.pageStart)
    }
  }, [
    clearSelection,
    handleNavigateHighlight,
    handleSelectChapter,
    handleReaderModeChange,
    highlights,
    readerMode,
  ])

  const followedLink = useRef(false)
  useEffect(() => {
    if (followedLink.current || !isPdfPageRendered || notesLoading || highlightsLoading) return
    if (readerMode === 'reading' && !reflowedReaderRef.current && readingContentState.status !== 'unavailable' && readingContentState.status !== 'error') return
    const id = new URLSearchParams(location.search).get('item')
    if (!id) return
    const note = notes.find(item => item.id === id)
    const mark = highlights.find(item => item.id === id)
    if (note) {
      followedLink.current = true
      handleNavigateNote(note)
      handleOpenAnnotations({ tab: 'notes', noteId: note.id })
    } else if (mark) {
      followedLink.current = true
      handleNavigateHighlight(mark)
    }
  }, [notes, highlights, notesLoading, highlightsLoading, readerMode, readingContentState.status, isPdfPageRendered, handleNavigateNote, handleNavigateHighlight, handleOpenAnnotations])

  function handleRetryPdf() {
    setViewerPageCount(null)
    setIsPdfPageRendered(false)
    setPdfState({ status: 'idle' })
    setPdfLoadAttempt((attempt) => attempt + 1)
  }

  function handleRetryReadingContent() {
    setReadingContentState({ status: 'idle' })
    setReadingContentLoadAttempt((attempt) => attempt + 1)
  }

  function openOriginalPdf() {
    handleReaderModeChange('pdf')
  }

  function goToLibrary() {
    if (progressReadyToSaveRef.current) {
      queueCurrentProgress(currentPageRef.current)
      void flushProgress()
    }

    navigate('/library')
  }

  // --- Loading state ---
  if (readerState.status === 'loading') {
    return (
      <main className={`${readerMoodClass} flex min-h-0 flex-1 flex-col bg-sophia-bg text-sophia-text`}>
        <div className="flex h-14 shrink-0 items-center border-b border-sophia-border bg-sophia-surface px-4">
          <p className="m-0 text-sm font-semibold text-sophia-text-muted">Sophia Reader</p>
        </div>
        <div className="grid flex-1 place-items-center">
          <div className="grid justify-items-center gap-4" role="status">
            <span
              className="h-9 w-9 animate-spin rounded-full border-2 border-sophia-border border-t-sophia-primary"
              aria-hidden="true"
            />
            <p className="m-0 text-sm font-semibold text-sophia-text-muted">
              Opening your book...
            </p>
          </div>
        </div>
      </main>
    )
  }

  // --- Error / Not Ready states ---
  if (readerState.status === 'error') {
    return (
      <main className={`${readerMoodClass} flex min-h-0 flex-1 flex-col bg-sophia-bg text-sophia-text`}>
        <div className="flex h-14 shrink-0 items-center border-b border-sophia-border bg-sophia-surface px-4">
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-sophia-text-muted transition-colors hover:bg-sophia-bg hover:text-sophia-text focus:outline-none focus-visible:ring-2 focus-visible:ring-sophia-primary"
            onClick={goToLibrary}
            aria-label="Back to library"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M17 10a.75.75 0 0 1-.75.75H5.612l4.158 3.96a.75.75 0 1 1-1.04 1.08l-5.5-5.25a.75.75 0 0 1 0-1.08l5.5-5.25a.75.75 0 1 1 1.04 1.08L5.612 9.25H16.25A.75.75 0 0 1 17 10Z"
                clipRule="evenodd"
              />
            </svg>
            Library
          </button>
        </div>
        <div className="grid flex-1 place-items-center px-5 text-center" role="alert">
          <div className="grid max-w-[460px] justify-items-center gap-4">
            <h1 className="m-0 text-2xl font-semibold tracking-normal text-sophia-text">
              We could not open this book.
            </h1>
            <p className="m-0 text-sm leading-6 text-sophia-text-muted">
              {readerState.message}
            </p>
            <button
              type="button"
              className="min-h-11 rounded-lg bg-sophia-primary px-5 text-sm font-bold text-sophia-bg focus:outline-none focus-visible:ring-2 focus-visible:ring-sophia-primary"
              onClick={goToLibrary}
            >
              Return to library
            </button>
          </div>
        </div>
      </main>
    )
  }

  // --- Ready state ---
  const { book } = readerState.data
  const chapters = readerChapters
  const hasChapters = chapters.length > 0
  const activeChapter = findChapterForPage(chapters, currentPage)
  const effectivePageCount = viewerPageCount ?? book.pageCount
  const annotationsButton = (
    <AnnotationsTrigger
      open={annotationsPanelOpen}
      count={highlights.length + notes.length}
      hasError={Boolean(highlightsLoadError || highlightMutationError || notesLoadError || noteMutationError)}
      onClick={() => annotationsPanelOpen ? closeAnnotationsPanel() : handleOpenAnnotations()}
    />
  )

  return (
    <PortalContainerProvider container={readerElement}>
      <main
        ref={readerRootRef}
        className={`${readerMoodClass} reader-root flex min-h-0 flex-1 flex-col overflow-hidden bg-sophia-bg text-sophia-text`}
        data-fullscreen={isFullscreen ? 'true' : 'false'}
        data-reader-root
      >
        <PdfReadingMoodFilters />
        {toolError && <p role="alert" className="px-4 py-2 text-sm">{toolError}</p>}
        {/* Reader header */}
        <ReaderHeader
          title={book.title}
          author={book.author}
          currentPage={currentPage}
          pageCount={effectivePageCount}
          currentChapterTitle={activeChapter?.title ?? null}
          hasChapters={hasChapters}
          onToggleChapters={toggleChapterDrawer}
          modeSelector={<ReaderModeToggle mode={readerMode} disabled={preferencesLoading} onChange={handleReaderModeChange} />}
          pdfControls={readerMode === 'pdf' ? <div ref={setToolbarTarget} className="pdf-tools-host" /> : null}
          actions={
            <>
              <Bookmarks bookId={userBookId} page={currentPage} onNavigate={handleSelectChapter} />
              {readerMode === 'reading' && annotationsButton}
              {fullscreenSupported && !isFullscreen ? (
                <ReaderFullscreenToggle
                  onEnter={enterFullscreen}
                />
              ) : null}
            </>
          }
          settings={
            <ReaderPreferencesPanel
              direction={direction}
              onDirectionChange={value => {
                manualDirection.current = true
                void changeBook(userBookId, { direction: value }).then(() => setDirection(value), error => setToolError(error.message))
              }}
              preferences={{ ...preferences, readerMode }}
              loading={preferencesLoading}
              saving={preferencesSaving}
              error={preferencesError}
              moodClassName={readerMoodClass}
              onChange={updatePreferences}
              onReset={resetPreferences}
            />
          }
        />

        {progressLoadState.status === 'error' || progressSaveError ? (
          <p
            className="m-0 shrink-0 border-b border-sophia-border bg-sophia-surface px-4 py-2 text-center text-xs text-sophia-text-muted"
            role="status"
          >
            {progressSaveError ?? 'Your saved position could not be restored. Reading starts here.'}
          </p>
        ) : null}

        {fullscreenError ? (
          <p
            className="m-0 shrink-0 border-b border-sophia-border bg-sophia-surface px-4 py-2 text-center text-xs text-sophia-text-muted"
            role="status"
          >
            {fullscreenError}
          </p>
        ) : null}

        {highlightNotice ? (
          <p
            className="m-0 shrink-0 border-b border-sophia-border bg-sophia-surface px-4 py-2 text-center text-xs text-sophia-text-muted"
            role="status"
          >
            {highlightNotice}
          </p>
        ) : null}

        {/* Main content area: sidebar + viewer */}
        <div className="flex min-h-0 flex-1" data-reader-content>
          {/* Desktop sidebar */}
          <ReaderSidebar
            chapters={chapters}
            currentPage={currentPage}
            onSelectChapter={handleSelectChapter}
          />

          {/* Only the active reading surface is mounted. */}
          <div
            className="relative min-h-0 min-w-0 flex-1"
            data-reader-viewer-container
          >
            {preferencesLoading ? (
              <div className="grid h-full place-items-center">
                <div className="grid justify-items-center gap-4" role="status">
                  <span
                    className="h-9 w-9 animate-spin rounded-full border-2 border-sophia-border border-t-sophia-primary"
                    aria-hidden="true"
                  />
                  <p className="m-0 text-sm font-semibold text-sophia-text-muted">
                    Preparing your reading view...
                  </p>
                </div>
              </div>
            ) : null}

            {!preferencesLoading ? (
              <div className={readerMode === 'reading' && isPdfPageRendered ? 'hidden' : 'h-full'}>
                {pdfState.status === 'loading' || pdfState.status === 'idle' ? (
                  <div className="grid h-full place-items-center">
                    <div className="grid justify-items-center gap-4" role="status">
                      <span
                        className="h-9 w-9 animate-spin rounded-full border-2 border-sophia-border border-t-sophia-primary"
                        aria-hidden="true"
                      />
                      <p className="m-0 text-sm font-semibold text-sophia-text-muted">
                        Loading the original PDF...
                      </p>
                    </div>
                  </div>
                ) : null}

                {pdfState.status === 'error' ? (
                  <div className="grid h-full place-items-center px-5 text-center">
                    <div className="grid max-w-[400px] justify-items-center gap-4">
                      <h2 className="m-0 text-lg font-semibold text-sophia-text">
                        Unable to display this book.
                      </h2>
                      <p className="m-0 text-sm leading-6 text-sophia-text-muted">
                        {pdfState.message}
                      </p>
                      <div className="flex gap-3">
                        <button
                          type="button"
                          className="min-h-10 rounded-lg border border-sophia-border px-4 text-sm font-semibold text-sophia-text hover:border-sophia-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-sophia-primary"
                          onClick={goToLibrary}
                        >
                          Back to library
                        </button>
                        <button
                          type="button"
                          className="min-h-10 rounded-lg bg-sophia-primary px-4 text-sm font-bold text-sophia-bg focus:outline-none focus-visible:ring-2 focus-visible:ring-sophia-primary"
                          onClick={handleRetryPdf}
                        >
                          Retry
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}

                {pdfState.status === 'ready' ? (
                  <PDFViewer
                    ref={viewerRef}
                    src={pdfState.blobUrl}
                    sourceBytes={pdfState.sourceBytes}
                    defaultZoom={viewerZoom}
                    fileName={book.title}
                    toolbarTarget={toolbarTarget}
                    toolbarActions={annotationsButton}
                    showToolbar={readerMode === 'pdf'}
                    showDownload={false}
                    showUpload={false}
                    showRotateControls={false}
                    onActivePageChange={readerMode === 'pdf' ? handleActivePageChange : undefined}
                    onDocumentLoadError={handleDocumentLoadError}
                    onDocumentLoadSuccess={handleDocumentLoadSuccess}
                    onPageRenderError={handlePageRenderError}
                    onPageRenderSuccess={handlePageRenderSuccess}
                    onTextSelectionChange={handlePdfTextSelectionChange}
                    onTextSelectionError={handlePdfTextSelectionError}
                    renderPageOverlay={renderPdfHighlights}
                    onThumbnailSidebarOpenChange={handleThumbnailSidebarOpenChange}
                    thumbnailSidebarOpen={preferences.readerSidebarOpen}
                    className="h-full w-full"
                  />
                ) : null}

                {pdfState.status === 'ready' && !isPdfPageRendered ? (
                  <div className="absolute inset-0 z-20 grid place-items-center bg-sophia-bg/95">
                    <div className="grid justify-items-center gap-4" role="status">
                      <span
                        className="h-9 w-9 animate-spin rounded-full border-2 border-sophia-border border-t-sophia-primary"
                        aria-hidden="true"
                      />
                      <p className="m-0 text-sm font-semibold text-sophia-text-muted">
                        Rendering the page...
                      </p>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {!preferencesLoading && readerMode === 'reading' ? (
              <>
                {readingContentState.status === 'loading' ||
                readingContentState.status === 'idle' ? (
                  <div className="grid h-full place-items-center">
                    <div className="grid justify-items-center gap-4" role="status">
                      <span
                        className="h-9 w-9 animate-spin rounded-full border-2 border-sophia-border border-t-sophia-primary"
                        aria-hidden="true"
                      />
                      <p className="m-0 text-sm font-semibold text-sophia-text-muted">
                        Preparing the reading view...
                      </p>
                    </div>
                  </div>
                ) : null}

                {readingContentState.status === 'ready' ? (
                  <ReflowedReadingMode
                    ref={reflowedReaderRef}
                    content={readingContentState.data}
                    direction={direction}
                    initialPage={currentPage}
                    preferences={{ ...preferences, readerMode }}
                    highlights={highlights}
                    preview={highlightPreview}
                    activeHighlightId={activeHighlightId}
                    onActivePageChange={handleActivePageChange}
                    onHighlightActivate={activateHighlight}
                    onSelectionCapture={captureSelection}
                  />
                ) : null}

                {readingContentState.status === 'unavailable' ||
                readingContentState.status === 'error' ? (
                  <div className="grid h-full place-items-center px-5 text-center" role="alert">
                    <div className="grid max-w-[440px] justify-items-center gap-4">
                      <h2 className="m-0 text-xl font-semibold text-sophia-text">
                        Reading Mode is not available for this book.
                      </h2>
                      <p className="m-0 text-sm leading-6 text-sophia-text-muted">
                        {readingContentState.status === 'error'
                          ? readingContentState.message
                          : 'This PDF has no selectable text. You can read the original pages and bookmark them.'}
                      </p>
                      <div className="flex flex-wrap justify-center gap-3">
                        {readingContentState.status === 'error' ? (
                          <button
                            type="button"
                            className="min-h-10 rounded-lg border border-sophia-border px-4 text-sm font-semibold text-sophia-text hover:border-sophia-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-sophia-primary"
                            onClick={handleRetryReadingContent}
                          >
                            Retry
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="min-h-10 rounded-lg bg-sophia-primary px-4 text-sm font-bold text-sophia-bg focus:outline-none focus-visible:ring-2 focus-visible:ring-sophia-primary"
                          onClick={openOriginalPdf}
                        >
                          Open Original PDF
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
          <AnnotationPanel
            isOpen={annotationsPanelOpen}
            activeTab={annotationsPanelTab}
            onExport={() => exportMarkdown(userBookId, book.title)}
            selectedNoteId={annotationsPanelNoteId}
            highlights={highlights}
            notes={notes}
            chapters={chapters}
            currentPage={currentPage}
            currentChapter={activeChapter}
            activeHighlightId={activeHighlightId}
            highlightsLoading={highlightsLoading}
            notesLoading={notesLoading}
            highlightsError={highlightsLoadError ?? highlightMutationError}
            notesError={notesLoadError ?? noteMutationError}
            deletingHighlightIds={deletingHighlightIds}
            deletingNoteIds={deletingNoteIds}
            onClose={closeAnnotationsPanel}
            onSelectTab={selectAnnotationsTab}
            onSelectNote={selectAnnotationNote}
            onRetryHighlights={handleRetryHighlights}
            onRetryNotes={handleRetryNotes}
            onNavigateHighlight={handleNavigateHighlight}
            onNavigateNote={handleNavigateNote}
            onAddHighlightNote={handleAddNoteToHighlight}
            onAddPageNote={handleAddPageNote}
            onAddChapterNote={handleAddChapterNote}
            onAddBookNote={handleAddBookNote}
            onEditNote={handleEditNote}
            onDeleteHighlight={handleDeleteHighlight}
            onDeleteNote={handleDeleteNote}
          />
        </div>

        {/* Mobile chapter drawer */}
        <ReaderMobileChapters
          chapters={chapters}
          currentPage={currentPage}
          isOpen={chapterDrawerOpen}
          onClose={closeChapterDrawer}
          onSelectChapter={handleSelectChapter}
        />

        {activeActionHighlight ? (
          <HighlightNoteActions
            highlight={activeActionHighlight}
            onColor={color => {
              void recolorHighlight(activeActionHighlight, color).then(refreshHighlights, error => setToolError(error.message))
            }}
            noteCount={notesForHighlight(activeActionHighlight.id).length}
            onAddNote={handleAddHighlightNote}
            onOpenNotes={handleOpenHighlightNotes}
            onClose={closeHighlightActions}
          />
        ) : null}

        {noteEditorState ? (
          <NoteEditor
            state={noteEditorState}
            saving={noteEditorSaving}
            onSave={handleSaveNote}
            onClose={closeNoteEditor}
          />
        ) : null}

        <ReaderSelectionToolbar
          selection={selection}
          error={selectionError ?? (selection ? highlightMutationError : null)}
          saving={highlightSaving}
          color={previewColor}
          colors={highlightColors}
          onColorChange={setPreviewColor}
          onHighlight={handleSaveHighlight}
          onAddNote={handleAddSelectionNote}
          onClear={clearSelection}
          onDismissError={dismissSelectionToolbarError}
        />
      </main>
    </PortalContainerProvider>
  )
}
