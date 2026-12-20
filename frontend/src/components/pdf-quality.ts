// Keep the virtual scroll buffer cheap, even for oversized PDF page boxes.
export function previewScale(width: number, height: number, zoom: number) {
  return Math.min(zoom, 1, Math.sqrt(600_000 / (width * height)), 1536 / Math.max(width, height))
}

// Only the visible tile grid uses this density. The viewport allowance is an
// estimate, excluding partially visible edge tiles and browser compositing.
export function tileDensity(dpr: number, width: number, height: number, sourceBytes = 0) {
  const allowance = Math.sqrt(12_000_000 / Math.max(1, width * height))
  // Full-fetch PDFs also occupy the worker heap. Reserve room for large
  // documents by dropping optional supersampling, retaining display density.
  const minimum = sourceBytes >= 256 * 1024 * 1024 ? 1 : 2
  return Math.max(1, Math.min(3, Math.max(minimum, dpr), Math.floor(allowance * 4) / 4))
}
