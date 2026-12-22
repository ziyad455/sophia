import { invoke } from '@tauri-apps/api/core'
import { desktop, type Records } from './desktop'
import { validateBackupRecords } from './validate-backup'

async function archive(signal: AbortSignal, restore: boolean) {
  signal.throwIfAborted()
  const cancel = () => void invoke('cancel_archive')
  signal.addEventListener('abort', cancel)
  try {
    if (restore) {
      const records = await desktop<Records>({ op: 'inspect' })
      validateBackupRecords(records)
      signal.throwIfAborted()
      if (!confirm('Replace your current library with this backup? Sophia will keep the current library and replace any older recovery copy.')) {
        throw new Error('Operation cancelled.')
      }
    }
    await desktop({ op: restore ? 'restore' : 'backup' })
  } finally {
    signal.removeEventListener('abort', cancel)
    if (restore) await desktop({ op: 'discard' }).catch(() => {})
  }
}
export const exportLibrary = (signal: AbortSignal) => archive(signal, false)
export const restoreLibrary = (signal: AbortSignal) => archive(signal, true)
export const undoRestore = () => desktop({ op: 'undo' })
