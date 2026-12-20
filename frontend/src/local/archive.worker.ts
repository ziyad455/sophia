import { hasPdfEnvelope, copyMedia, generationKey, readMedia, removeMedia, stores } from './library'
import { validateBackupRecords } from './validate-backup'
import type { ArchiveJob, Records } from './backup'
const controller = new AbortController()
const { signal } = controller
type Manifest = { version: 1; records: Records; files: { id: string; size: number; hashes: string[] }[] }
const chunkSize = 1024 * 1024
const manifestLimit = 32 * chunkSize
const allowedId = /^[a-z0-9-]{1,80}$/i

async function hashes(file: Blob) {
  const result: string[] = []
  for (let offset = 0; offset < file.size; offset += chunkSize) {
    signal.throwIfAborted()
    const digest = await crypto.subtle.digest('SHA-256', await file.slice(offset, offset + chunkSize).arrayBuffer())
    result.push(Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join(''))
  }
  return result
}

function mediaIds(records: Records) {
  return [...new Set([...records.books, ...records.tracks].map(row => row.mediaId ?? row.id))]
}

async function exportLibrary(records: Records) {
  const files = await Promise.all(mediaIds(records).map(async id => ({ id, file: await readMedia(id) })))
  const manifest: Manifest = { version: 1, records, files: [] }
  for (const { id, file } of files) manifest.files.push({ id, size: file.size, hashes: await hashes(file) })
  validate(manifest)
  const header = new TextEncoder().encode(JSON.stringify(manifest))
  if (header.length > manifestLimit) throw new Error('The library manifest is too large.')
  const size = new Uint8Array(4)
  new DataView(size.buffer).setUint32(0, header.length, true)
  return new Blob([size, header, ...files.map(item => item.file)])
}

function validate(manifest: Manifest) {
  if (manifest?.version !== 1 || !manifest.records || !Array.isArray(manifest.files)) throw new Error('Invalid Sophia backup.')
  for (const name of stores) {
    const rows = manifest.records[name]
    if (!Array.isArray(rows) || rows.some(row => !row || typeof row.id !== 'string' || !allowedId.test(row.id) ||
      (row.mediaId !== undefined && (typeof row.mediaId !== 'string' || !allowedId.test(row.mediaId)))) ||
      new Set(rows.map(row => row.id)).size !== rows.length) throw new Error('Invalid backup records.')
  }
  if (manifest.records.settings.some(row => ['restore-recovery', generationKey].includes(row.id))) throw new Error('Invalid recovery record.')
  validateBackupRecords(manifest.records)
  const ids = mediaIds(manifest.records)
  if (manifest.files.length !== ids.length || new Set(manifest.files.map(file => file.id)).size !== ids.length ||
    manifest.files.some(file => !ids.includes(file.id) || !Number.isSafeInteger(file.size) || file.size < 1 ||
      !Array.isArray(file.hashes) || file.hashes.length !== Math.ceil(file.size / chunkSize))) {
    throw new Error('Invalid backup file inventory.')
  }
}

async function restoreLibrary(file: File) {
  if (file.size < 5) throw new Error('The backup is incomplete.')
  const length = new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(0, true)
  if (length > manifestLimit || length + 4 > file.size) throw new Error('Invalid backup manifest.')
  const manifest: Manifest = JSON.parse(await file.slice(4, 4 + length).text())
  validate(manifest)
  let offset = 4 + length
  const copied = new Map<string, string>()
  try {
    for (const entry of manifest.files) {
      const media = file.slice(offset, offset + entry.size)
      if (media.size !== entry.size) {
        throw new Error('A file failed its backup integrity check.')
      }
      const id = crypto.randomUUID()
      signal.throwIfAborted()
      await copyMedia(id, media, signal)
      copied.set(entry.id, id)
      const staged = await readMedia(id)
      if ((await hashes(staged)).some((digest, index) => digest !== entry.hashes[index])) {
        throw new Error('A file failed its backup integrity check.')
      }
      if (manifest.records.books.some(book => (book.mediaId ?? book.id) === entry.id) &&
        !(await hasPdfEnvelope(staged))) throw new Error('The backup contains an invalid PDF.')

      offset += entry.size
    }
    if (offset !== file.size) throw new Error('Unexpected data at the end of the backup.')
    for (const row of [...manifest.records.books, ...manifest.records.tracks]) row.mediaId = copied.get(row.mediaId ?? row.id)
    signal.throwIfAborted()
    return manifest.records
  } catch (error) {
    await Promise.allSettled([...copied.values()].map(removeMedia))
    throw error
  }
}


self.onmessage = async ({ data }: MessageEvent<ArchiveJob | 'cancel'>) => {
  if (data === 'cancel') {
    controller.abort()
    return
  }
  try {
    const result = 'file' in data ? await restoreLibrary(data.file) : await exportLibrary(data.records)
    self.postMessage({ result })
  } catch (error) {
    self.postMessage({ error: signal.aborted ? 'Operation cancelled.' :
      error instanceof Error ? error.message : 'The archive operation failed.' })
  }
}
