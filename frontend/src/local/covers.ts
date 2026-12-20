import type { PdfDocumentObject } from '@embedpdf/models'
import { loadSharedPdfEngine, retainSharedPdfEngine } from '../components/pdf-thumbnail-utils'
import { readMedia } from './library'

// Restoration assigns fresh media IDs. A derived cover never replaces source data.
const pending = new Map<string, Promise<Blob>>()
let queue = Promise.resolve()
const cacheName = 'sophia-covers-v1'

async function directory() {
  return (await navigator.storage.getDirectory()).getDirectoryHandle(cacheName, { create: true })
}

export async function forgetCover(id: string) {
  await (await directory()).removeEntry(id)
}

async function render(id: string, opened?: PdfDocumentObject) {
  const release = retainSharedPdfEngine()
  let url: string | undefined
  try {
    const engine = await loadSharedPdfEngine()
    if (!opened) url = URL.createObjectURL(await readMedia(id))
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
    if (url) URL.revokeObjectURL(url)
    release()
  }
}

async function load(id: string, opened?: PdfDocumentObject, signal?: AbortSignal) {
  try {
    const file = await (await (await directory()).getFileHandle(id)).getFile()
    if (file.size) return file
  } catch {
    /* A missing or unavailable cache is safe to regenerate. */
  }
  const job = async () => {
    signal?.throwIfAborted()
    const blob = await render(id, opened)
    if (!blob.size) throw new Error('Empty thumbnail')
    try {
      const file = await (await directory()).getFileHandle(id, { create: true })
      await blob.stream().pipeTo(await file.createWritable())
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
