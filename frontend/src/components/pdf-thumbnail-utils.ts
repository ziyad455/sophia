import type { PdfEngine } from "@embedpdf/models"
import pdfiumWasmUrl from "@embedpdf/pdfium/pdfium.wasm?url"

const PDFIUM_WASM_URL = new URL(pdfiumWasmUrl, import.meta.url).href

let sharedEnginePromise: Promise<PdfEngine> | null = null
export function loadSharedPdfEngine() {
  sharedEnginePromise ??= import("@embedpdf/engines/pdfium-worker-engine").then(
    ({ createPdfiumEngine }) => createPdfiumEngine(PDFIUM_WASM_URL, { fontFallback: null })
  )

  return sharedEnginePromise
}

let engineUsers = 0
export function retainSharedPdfEngine() {
  engineUsers++
  return () => {
    engineUsers--
    // Defer past React's cleanup/setup cycle when switching books.
    setTimeout(() => {
      if (engineUsers || !sharedEnginePromise) return
      const previous = sharedEnginePromise
      sharedEnginePromise = null
      void previous.then(engine => engine.destroy?.().toPromise()).catch(() => {})
    }, 0)
  }
}
