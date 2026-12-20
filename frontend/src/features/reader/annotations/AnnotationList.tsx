import { NotebookPen, Highlighter } from 'lucide-react'
import type { ReaderHighlight } from '../highlights'
import type { ReaderNote } from '../notes'
import { HighlightListItem } from './HighlightListItem'
import { NoteListItem } from './NoteListItem'
import type { AnnotationListItem, AnnotationTab } from './annotation.types'

type AnnotationListProps = {
  tab: AnnotationTab
  items: AnnotationListItem[]
  highlightsLoading: boolean
  notesLoading: boolean
  highlightsError: string | null
  notesError: string | null
  activeHighlightId: string | null
  deletingHighlightIds: Set<string>
  deletingNoteIds: Set<string>
  onNavigateHighlight: (highlight: ReaderHighlight) => void
  onAddHighlightNote: (highlight: ReaderHighlight) => void
  onNavigateNote: (note: ReaderNote) => void
  onViewNote: (note: ReaderNote) => void
  onEditNote: (note: ReaderNote) => void
  onDeleteHighlight: (highlightId: string) => Promise<void>
  onDeleteNote: (noteId: string) => Promise<void>
}

function emptyMessage(tab: AnnotationTab) {
  const Icon = tab === 'highlights' ? Highlighter : NotebookPen
  return (
    <div className="annotations-empty">
      <Icon size={34} strokeWidth={1.4} aria-hidden="true" />
      <h3>No {tab === 'all' ? 'annotations' : tab} yet</h3>
      <p>
        {tab === 'highlights'
          ? 'Select text in the book and choose Highlight to save a passage.'
          : 'Select a passage, or use Add note to write about this page or book.'}
      </p>
    </div>
  )
}

export function AnnotationList({
  tab,
  items,
  highlightsLoading,
  notesLoading,
  highlightsError,
  notesError,
  activeHighlightId,
  deletingHighlightIds,
  deletingNoteIds,
  onNavigateHighlight,
  onAddHighlightNote,
  onNavigateNote,
  onViewNote,
  onEditNote,
  onDeleteHighlight,
  onDeleteNote,
}: AnnotationListProps) {
  const loading =
    tab === 'all'
      ? highlightsLoading || notesLoading
      : tab === 'highlights'
        ? highlightsLoading
        : notesLoading
  const hasError =
    tab === 'all'
      ? Boolean(highlightsError || notesError)
      : tab === 'highlights'
        ? Boolean(highlightsError)
        : Boolean(notesError)

  return (
    <div
      id={`annotations-panel-${tab}`}
      role="tabpanel"
      aria-labelledby={`annotations-tab-${tab}`}
      tabIndex={0}
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain focus:outline-none"
    >
      {items.length === 0 && loading ? (
        <p className="m-0 px-5 py-8 text-center text-sm text-sophia-text-muted" role="status">
          Opening your annotations...
        </p>
      ) : null}

      {items.length === 0 && !loading && !hasError ? (
        <div className="px-7 py-14 text-center">{emptyMessage(tab)}</div>
      ) : null}

      {items.map((item) =>
        item.kind === 'highlight' ? (
          <HighlightListItem
            key={`highlight-${item.id}`}
            item={item}
            active={item.id === activeHighlightId}
            deleting={deletingHighlightIds.has(item.id)}
            onNavigate={onNavigateHighlight}
            onAddNote={onAddHighlightNote}
            onViewNote={onViewNote}
            onDelete={onDeleteHighlight}
          />
        ) : (
          <NoteListItem
            key={`note-${item.id}`}
            item={item}
            deleting={deletingNoteIds.has(item.id)}
            onNavigate={onNavigateNote}
            onView={onViewNote}
            onEdit={onEditNote}
            onDelete={onDeleteNote}
          />
        ),
      )}
    </div>
  )
}
