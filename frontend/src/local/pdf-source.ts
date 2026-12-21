// The pinned engine expects one transferable buffer. Keep native responses small.
export async function readPdf(url: string, options?: RequestInit) {
  const source = new URL(url)
  if (source.protocol !== 'sophia:' && source.origin !== 'http://sophia.localhost') {
    throw new Error('Unsupported document source.')
  }
  const size = Number(source.searchParams.get('size'))
  if (!Number.isSafeInteger(size) || size <= 0) throw new Error('Invalid document size.')
  source.search = ''
  const bytes = new Uint8Array(size)
  for (let offset = 0; offset < size;) {
    const response = await fetch(source.href + '/' + offset, options)
    if (!response.ok) throw new Error('Cannot open this book.')
    const chunk = new Uint8Array(await response.arrayBuffer())
    if (!chunk.length || offset + chunk.length > size) throw new Error('Incomplete document.')
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes.buffer
}
