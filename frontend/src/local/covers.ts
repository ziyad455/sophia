import type { PdfDocumentObject } from '@embedpdf/models'
import { loadSharedPdfEngine, retainSharedPdfEngine } from '../components/pdf-thumbnail-utils'
import { desktop, fileUrl, pdfSource } from './desktop'

// Restoration assigns fresh media IDs. A derived cover never replaces source data.
const pending = new Map<string, Promise<Blob>>()
let queue = Promise.resolve()
export function forgetCover(id: string) {
  return desktop({ op: 'cover', id })
}

async function render(id: string, opened?: PdfDocumentObject) {
  const release = retainSharedPdfEngine()
  let url: string | undefined
  try {
    const engine = await loadSharedPdfEngine()
    if (!opened) url = (await pdfSource(id)).url
    const doc =
      opened ?? (await engine.openDocumentUrl({ id: url!, url: url! }, { mode: 'full-fetch' }).toPromise())
    try {
      const page = doc.pages[0]
      if (!page) throw new Error('Missing first page')
      const scaleFactor = Math.min(440 / page.size.width, 660 / page.size.height)
      return await engine
        .renderThumbnail(doc, page, {
          scaleFactor,
          dpr: 1,
          imageType: 'image/webp',
          imageQuality: 0.88,
          withAnnotations: true,
        })
        .toPromise()
    } finally {
      if (!opened) await engine.closeDocument(doc).toPromise()
    }
  } finally {
    release()
  }
}

async function load(id: string, opened?: PdfDocumentObject, signal?: AbortSignal) {
  try {
    const response = await fetch(fileUrl(id) + '/cover')
    if (response.ok) return await response.blob()
  } catch {
    /* A missing or unavailable cache is safe to regenerate. */
  }
  const job = async () => {
    signal?.throwIfAborted()
    const blob = await render(id, opened)
    if (!blob.size) throw new Error('Empty thumbnail')
    try {
      await desktop({ op: 'cover', id, bytes: Array.from(new Uint8Array(await blob.arrayBuffer())) })
    } catch {
      /* A full cache must not prevent viewing the rendered cover. */
    }
    return blob
  }
  if (opened) return job()
  const result = queue.then(job)
  queue = result.then(
    () => {},
    () => {},
  )
  return result
}

export function bookCover(id: string, opened?: PdfDocumentObject, signal?: AbortSignal): Promise<Blob> {
  const existing = pending.get(id)
  if (existing)
    return existing.catch(() => {
      signal?.throwIfAborted()
      return bookCover(id, opened, signal)
    })
  const job = load(id, opened, signal).finally(() => pending.delete(id))
  pending.set(id, job)
  return job
}
