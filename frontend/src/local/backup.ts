import { generationKey, removeMedia, request, stores, transaction, type Store } from './library'
import { download } from './download'

type Row = { id: string; mediaId?: string; [key: string]: unknown }
export type Records = Record<Store, Row[]>
export type ArchiveJob = { file: File } | { records: Records }

async function prepare(job: ArchiveJob, signal: AbortSignal): Promise<Blob | Records> {
  signal.throwIfAborted()
  const worker = new Worker(new URL('./archive.worker.ts', import.meta.url), { type: 'module' })
  const cancel = () => worker.postMessage('cancel')
  signal.addEventListener('abort', cancel)
  try {
    return await new Promise<Blob | Records>((resolve, reject) => {
      worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.result)
      worker.onmessageerror = worker.onerror = () => reject(new Error('Could not process this backup.'))
      worker.postMessage(job)
    })
  } finally {
    worker.terminate()
    signal.removeEventListener('abort', cancel)
  }
}

export async function exportLibrary(signal: AbortSignal) {
  const records = await transaction([...stores], 'readonly', snapshot)
  const archive = await prepare({ records }, signal)
  signal.throwIfAborted()
  if (!(archive instanceof Blob)) throw new Error('Could not create a portable backup.')
  download(archive, 'sophia-library.sophia')
}

async function snapshot(tx: IDBTransaction) {
  const entries = await Promise.all(stores.map(async name => {
    const rows: Row[] = await request(tx.objectStore(name).getAll())
    return [name, rows.filter(row => name !== 'settings' || !['restore-recovery', generationKey].includes(row.id))] as const
  }))
  return Object.fromEntries(entries) as Records
}

async function replace(tx: IDBTransaction, records: Records) {
  for (const name of stores) {
    const store = tx.objectStore(name)
    await request(store.clear())
    for (const row of records[name]) await request(store.add(row))
  }
  await request(tx.objectStore('settings').put({ id: generationKey, value: crypto.randomUUID() }))
}

export async function restoreLibrary(file: File, signal: AbortSignal, activating: () => void) {
  const records = await prepare({ file }, signal)
  if (records instanceof Blob) throw new Error('Could not restore this file.')
  try {
    signal.throwIfAborted()
    activating()
    await transaction([...stores], 'readwrite', async tx => {
      const previous = await snapshot(tx)
      await replace(tx, records)
      await request(tx.objectStore('settings').put({ id: 'restore-recovery', records: previous }))
    })
  } catch (error) {
    await Promise.allSettled([...records.books, ...records.tracks].map(row => removeMedia(row.mediaId!)))
    throw error
  }
}

export async function undoRestore() {
  await transaction([...stores], 'readwrite', async tx => {
    const recovery: { records: Records; redo?: boolean } | undefined = await request(tx.objectStore('settings').get('restore-recovery'))
    if (!recovery) throw new Error('There is no previous library to restore.')
    // Include edits made in any tab since restore in the reverse snapshot.
    const current = await snapshot(tx)
    await replace(tx, recovery.records)
    await request(tx.objectStore('settings').put({ id: 'restore-recovery', records: current, redo: !recovery.redo }))
  })
}
