import { get, request, transaction } from '../../../local/library'
import { readStoredTheme } from '../../../theme'
import { DEFAULT_READER_PREFERENCES } from './reader-preferences.defaults'
import type { ReaderPreferences, ReaderPreferencesUpdate } from './reader-preferences.types'

type Record = { id: 'reader'; preferences: ReaderPreferences }

export async function getReaderPreferences({ signal }: {signal?: AbortSignal} = {}) {
  const record = await get<Record>('settings', 'reader')
  signal?.throwIfAborted()
  return { preferences: { ...DEFAULT_READER_PREFERENCES, readingMood: readStoredTheme(), ...record?.preferences } }
}

export function patchReaderPreferences(update: ReaderPreferencesUpdate) {
  return transaction(['settings'], 'readwrite', async tx => {
    const store = tx.objectStore('settings')
    const record: Record | undefined = await request(store.get('reader'))
    const preferences = { ...DEFAULT_READER_PREFERENCES, readingMood: readStoredTheme(), ...record?.preferences, ...update }
    await request(store.put({ id: 'reader', preferences }))
    return { preferences }
  })
}
