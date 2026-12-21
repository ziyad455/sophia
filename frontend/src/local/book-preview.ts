import { loadSharedPdfEngine, retainSharedPdfEngine } from '../components/pdf-thumbnail-utils'
import { declaredLanguage, type BookLanguage } from './book-details'
import { fileUrl, type Selection } from './desktop'

export type BookPreview = {
  cover: Blob | null
  pageCount: number
  title: string | null
  author: string | null
  language: BookLanguage | null
}

const CHUNK = 2 * 1024 * 1024

// A catalog sits near the start or the end of a PDF. Compressed catalogs stay undetected.
async function language(base: string, size: number) {
  try {
    const offsets = size > CHUNK ? [0, size - CHUNK] : [0]
    const decoder = new TextDecoder('latin1')
    let raw = ''
    for (const offset of offsets) {
      const response = await fetch(base + '/' + offset)
      if (response.ok) raw += decoder.decode(await response.arrayBuffer())
    }
    return declaredLanguage(raw)
  } catch {
    return null
  }
}

// Reads the chosen PDF before import. Nothing is written to the library.
export async function previewSelection(file: Selection): Promise<BookPreview> {
  const base = fileUrl(file.token)
  const url = base + '?size=' + file.size
  const release = retainSharedPdfEngine()
  try {
    const engine = await loadSharedPdfEngine()
    const doc = await engine.openDocumentUrl({ id: url, url }, { mode: 'full-fetch' }).toPromise()
    try {
      const metadata = await engine.getMetadata(doc).toPromise().catch(() => null)
      const page = doc.pages[0]
      let cover: Blob | null = null
      if (page) {
        const scaleFactor = Math.min(440 / page.size.width, 660 / page.size.height)
        cover = await engine
          .renderThumbnail(doc, page, { scaleFactor, dpr: 1, imageType: 'image/webp', imageQuality: 0.88, withAnnotations: true })
          .toPromise()
          .catch(() => null)
      }
      return {
        cover: cover?.size ? cover : null,
        pageCount: doc.pageCount,
        title: metadata?.title ?? null,
        author: metadata?.author ?? null,
        language: await language(base, file.size),
      }
    } finally {
      await engine.closeDocument(doc).toPromise().catch(() => {})
    }
  } finally {
    release()
  }
}
