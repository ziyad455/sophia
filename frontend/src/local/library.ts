// Keep every v1 store in snapshots and undo, including dormant data from older releases.
export const stores = ['books', 'notes', 'highlights', 'settings', 'tracks', 'bookmarks'] as const
export type Store = typeof stores[number]
export const generationKey = 'library-generation'
let generation: string | null | undefined

export function request<T>(operation: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    operation.onsuccess = () => resolve(operation.result)
    operation.onerror = () => reject(operation.error)
  })
}

export async function transaction<T>(
  names: Store[],
  mode: IDBTransactionMode,
  run: (tx: IDBTransaction) => Promise<T>,
): Promise<T> {
  const opening = indexedDB.open('sophia-library', 1)
  opening.onupgradeneeded = () => {
    for (const name of stores) opening.result.createObjectStore(name, { keyPath: 'id' })
  }
  const database = await request(opening)
  database.onversionchange = () => database.close()
  try {
    const tx = database.transaction([...new Set([...names, 'settings'])], mode)
    const complete = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? new Error('The library change was cancelled.'))
    })
    void complete.catch(() => {})
    try {
      const marker: { value: string } | undefined = await request(tx.objectStore('settings').get(generationKey))
      const active = marker?.value ?? null
      if (generation === undefined) generation = active
      if (active !== generation) throw new Error('The library was replaced in another tab. Reload Sophia to continue.')
      const result = await run(tx)
      await complete
      return result
    } catch (error) {
      try { tx.abort() } catch { /* Already settled. */ }
      throw error
    }
  } finally {
    database.close()
  }
}

export function list<T>(name: Store): Promise<T[]> {
  return transaction([name], 'readonly', tx => request(tx.objectStore(name).getAll()))
}

export function get<T>(name: Store, id: string): Promise<T | undefined> {
  return transaction([name], 'readonly', tx => request(tx.objectStore(name).get(id)))
}

export async function put<T extends { id: string }>(name: Store, value: T) {
  await transaction([name], 'readwrite', tx => request(tx.objectStore(name).put(value)))
}

export async function remove(name: Store, id: string) {
  await transaction([name], 'readwrite', tx => request(tx.objectStore(name).delete(id)))
}

async function media() {
  if (!navigator.storage?.getDirectory) throw new Error('This browser cannot store Sophia’s local files.')
  const root = await navigator.storage.getDirectory()
  return root.getDirectoryHandle('sophia-media', { create: true })
}

export async function copyMedia(id: string, file: Blob, signal?: AbortSignal) {
  const directory = await media()
  try {
    const handle = await directory.getFileHandle(id, { create: true })
    if (!file.size) throw new Error('The file is empty.')
    await file.stream().pipeTo(await handle.createWritable(), { signal })
    if ((await handle.getFile()).size !== file.size) throw new Error('The saved copy is incomplete.')
  } catch (error) {
    await directory.removeEntry(id).catch(() => {})
    if (error instanceof DOMException && error.name === 'QuotaExceededError') {
      throw new Error('Browser storage is full. Free space and try importing again.')
    }
    throw error
  }
}

export async function readMedia(id: string) {
  const directory = await media()
  return (await directory.getFileHandle(id)).getFile()
}

export async function removeMedia(id: string) {
  await (await media()).removeEntry(id)
}

export async function importPdf<T extends { id: string }>(row: T, file: File) {
  await copyMedia(row.id, file)
  try {
    await put('books', row)
  } catch (error) {
    await removeMedia(row.id).catch(() => {})
    throw error
  }
}

export function nextRevision(previous?: string) {
  return new Date(Math.max(Date.now(), previous ? Date.parse(previous) + 1 : 0)).toISOString()
}

export async function hasPdfEnvelope(file: Blob) {
  const [start, end] = await Promise.all([
    file.slice(0, 1024).text(),
    file.slice(-65536).text(),
  ])
  return /%PDF-\d\.\d/.test(start) && /startxref\s+\d+\s+%%EOF/.test(end)
}

export async function addBookItem(name: 'highlights' | 'bookmarks', bookId: string, item: { id: string }) {
  await transaction(['books', name], 'readwrite', async tx => {
    if (!await request(tx.objectStore('books').getKey(bookId))) throw new Error('This book has been removed.')
    await request(tx.objectStore(name).put(item))
  })
}
