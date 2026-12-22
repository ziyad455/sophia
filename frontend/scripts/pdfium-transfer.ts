import type { Plugin } from 'vite'

// EmbedPDF 2.14.4 owns the ArrayBuffer created by its URL loader. The buffer
// API can also receive caller-owned bytes, so only transfer URL-loader bytes.
export function pdfiumTransfer(): Plugin {
  return {
    name: 'sophia-pdfium-url-buffer-transfer',
    enforce: 'pre',
    transform(source, id) {
      const path = id.split('?')[0].replaceAll('\\', '/')
      if (path.endsWith('/@embedpdf/engines/dist/pdf-engine-D9v0RfKe.js')) {
        const original = 'content: arrayBuf'
        if (!source.includes(original)) this.error('Review the EmbedPDF URL buffer ownership before updating the engine.')
        const fetchStart = source.indexOf('const response = await this.options.fetcher(file.url')
        const fetchEnd = source.indexOf('const pdfFile =', fetchStart)
        if (fetchStart < 0 || fetchEnd < 0) this.error('Review EmbedPDF file loading.')
        return `import { readPdf } from '/src/local/pdf-source.ts'
          ${source.slice(0, fetchStart)}
          const arrayBuf = await readPdf(file.url, options?.requestOptions);
          ${source.slice(fetchEnd).replace(original, 'content: arrayBuf, sophiaOwnsBuffer: true')}`
      }
      if (path.endsWith('/@embedpdf/engines/dist/lib/pdfium/web/worker-engine.js')) {
        const original = 'this.worker.postMessage(request);'
        if (!source.includes(original)) this.error('Review the EmbedPDF worker transfer boundary before updating the engine.')
        // The bundled worker copies this buffer into PDFium's own allocation.
        // Release the transferred bytes at that boundary instead of waiting for GC.
        const copy = 'this.pdfiumModule.pdfium.HEAPU8.set(array, filePtr);'
        const open = source.indexOf('const array = new Uint8Array(file.content);')
        const index = source.indexOf(copy)
        if (open < 0 || index < open || index - open > 300) this.error('Review PDFium worker memory ownership.')
        const released = source.replace(copy, copy + ' if (file.sophiaOwnsBuffer && file.content.transfer) file.content.transfer(0);')
        return released.replace(original, `
          const file = method === "openDocumentBuffer" ? args[0] : undefined;
          if (file?.sophiaOwnsBuffer && file.content instanceof ArrayBuffer) {
            this.worker.postMessage(request, [file.content]);
          } else {
            this.worker.postMessage(request);
          }
        `)
      }
    },
  }
}
