// Suggests book details from what a PDF says about itself and from its file name.
// PDF info dictionaries often hold an export name or a software account, so every
// value is checked before it is offered. An author is never invented.

export type DetailSource = 'pdf' | 'file'
export type Suggestion = { value: string; source: DetailSource }
export type BookLanguage = 'en' | 'fr' | 'ar'

const PLACEHOLDER =
  /^(untitled|unknown|none|null|n\/a|title|author|document|doc|pdf|scan|scanned document|admin|administrator|user|owner|anonymous|default|temp|test)\s*\d*$/i
const FILE_LIKE = /\.(pdf|docx?|rtf|odt|pages|tex|dvi|ps|indd|qxd|pptx?|xlsx?|txt|html?)$/i
const EXPORT_PREFIX = /^(microsoft\s+(word|powerpoint|excel)|adobe|acrobat|libreoffice|openoffice)\b/i
const SOFTWARE =
  /\b(microsoft|adobe|acrobat|libreoffice|openoffice|calibre|pdf(creator|maker|tex)?|latex|scanner|camscanner|ghostscript|quark|indesign)\b/i

function tidy(value: string | null | undefined) {
  return (value ?? '').replace(/[\p{Cc}\u{200b}\u{feff}]+/gu, ' ').replace(/\s+/g, ' ').trim()
}

function meaningful(value: string) {
  return value.length > 1 && value.length <= 300 && /\p{L}/u.test(value) && !PLACEHOLDER.test(value)
}

export function usableTitle(value: string | null | undefined): string | null {
  const title = tidy(value)
  if (!meaningful(title) || FILE_LIKE.test(title) || EXPORT_PREFIX.test(title) || /[\\/]/.test(title)) return null
  return title
}

export function usableAuthor(value: string | null | undefined): string | null {
  const author = tidy(value)
  if (!meaningful(author) || FILE_LIKE.test(author) || SOFTWARE.test(author) || /[\\/@]/.test(author)) return null
  return author
}

export function titleFromFileName(name: string): string {
  const base = tidy(name).replace(/\.pdf$/i, '')
  let title = base
    .replace(/[_+.]+/g, ' ')
    .replace(/(?<=\S)-(?=\S)/g, ' ')
    .replace(/\s*\(\d+\)\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!title) return base
  if (title === title.toLowerCase()) title = title.charAt(0).toUpperCase() + title.slice(1)
  return title
}

export function suggestDetails(input: { fileName: string; title?: string | null; author?: string | null }): {
  title: Suggestion
  author: Suggestion | null
} {
  const title = usableTitle(input.title)
  const author = usableAuthor(input.author)
  return {
    title: title ? { value: title, source: 'pdf' } : { value: titleFromFileName(input.fileName), source: 'file' },
    author: author ? { value: author, source: 'pdf' } : null,
  }
}

const LANGUAGES: Record<string, BookLanguage> = { en: 'en', eng: 'en', fr: 'fr', fra: 'fr', fre: 'fr', ar: 'ar', ara: 'ar' }

// Reads the language a PDF declares for itself (/Lang). The text is never guessed from.
// Passages inside a book can declare their own language, so the most common one wins.
export function declaredLanguage(raw: string): BookLanguage | null {
  const counts = new Map<BookLanguage, number>()
  for (const match of raw.matchAll(/\/Lang\s*\(\s*([A-Za-z]{2,3})(?![A-Za-z])/g)) {
    const language = LANGUAGES[match[1].toLowerCase()]
    if (language) counts.set(language, (counts.get(language) ?? 0) + 1)
  }
  let best: BookLanguage | null = null
  for (const [language, count] of counts) if (!best || count > counts.get(best)!) best = language
  return best
}
