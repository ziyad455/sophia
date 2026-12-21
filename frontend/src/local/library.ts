// Keep every v1 store in snapshots and undo, including dormant data from older releases.
export const stores = ['books', 'notes', 'highlights', 'settings', 'tracks', 'bookmarks'] as const
export type Store = typeof stores[number]
import { desktop, type Change, type Records } from './desktop.ts'

// Reuse the reader's transaction callbacks. Only changed rows cross back to Rust.
function batch(records: Records, changes: Change[]) {
  return {
    objectStore(kind: Store) {
      const rows = records[kind]
      const get = (id: string) => rows.find(row => row.id === id)
      function put<T extends { id: string }>(row: T) {
        changes.push({ kind, id: row.id, row })
      }
      return {
        get, getAll: () => rows, getKey: (id: string) => get(id)?.id,
        put,
        add<T extends { id: string }>(row: T) {
          if (get(row.id)) throw new Error('Duplicate record.')
          put(row)
        },
        delete(id: string) { changes.push({ kind, id }) },
      }
    },
  }
}

export async function request<T>(value: unknown): Promise<T> {
  return value as T
}

let queue = Promise.resolve()
export function transaction<T>(
  names: Store[],
  mode: 'readonly' | 'readwrite',
  run: (tx: ReturnType<typeof batch>) => Promise<T>,
): Promise<T> {
  const job = queue.then(async () => {
    const { records, revision } = await desktop<{ records: Records; revision: number }>({ op: 'read', names })
    const changes: Change[] = []
    const result = await run(batch(records, changes))
    if (changes.length) {
      if (mode !== 'readwrite') throw new Error('Read-only transaction.')
      await desktop({ op: 'commit', revision, changes })
    }
    return result
  })
  queue = job.then(() => {}, () => {})
  return job
}

export function list<T>(name: Store): Promise<T[]> {
  return transaction([name], 'readonly', tx => request<T[]>(tx.objectStore(name).getAll()))
}
export function get<T>(name: Store, id: string): Promise<T | undefined> {
  return transaction([name], 'readonly', tx => request<T | undefined>(tx.objectStore(name).get(id)))
}
export async function remove(name: Store, id: string) {
  await transaction([name], 'readwrite', tx => request(tx.objectStore(name).delete(id)))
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
