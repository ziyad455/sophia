import { getBookNotes } from '../features/reader/notes/note.api'
import { getBookHighlights } from '../features/reader/highlights/highlight.api'
import { download } from './download'

export async function exportMarkdown(id: string, title: string) {
  const [notes, highlights] = await Promise.all([getBookNotes(id), getBookHighlights(id)])
  const heading = (page: number | null) => page ? `Page ${page}` : 'Book note'
  const quote = (text: string) => text.split(/\r?\n/).map(line => '> ' + line).join('\n')
  const sections = [
    '# ' + title.replace(/[\r\n]/g, ' '),
    ...notes.map(note => [`## ${heading(note.pageStart)}`, note.quote && quote(note.quote), note.content].filter(Boolean).join('\n\n')),
    ...highlights.filter(mark => mark.text.trim()).map(mark => `## ${heading(mark.pageStart)}\n\n${quote(mark.text)}`),
  ]
  download(new Blob([sections.join('\n\n')], { type: 'text/markdown;charset=utf-8' }), title.replace(/[\\/]/g, '-') + '.md')
}
