import { convertFileSrc, invoke } from '@tauri-apps/api/core'
import type { Store } from './library.ts'

export type Selection = { token: string; name: string; size: number }
export type Row = { id: string; [key: string]: unknown }
export type Records = Record<Store, Row[]>
export type Change = { kind: Store; id: string; row?: { id: string } }
type Action =
  | { op: 'read'; names: Store[] }
  | { op: 'commit'; revision: number; changes: Change[] }
  | { op: 'choose' | 'backup' | 'inspect' | 'restore' | 'discard' | 'undo' }
  | { op: 'import'; token: string; book: { id: string } }
  | { op: 'size'; id: string }
  | { op: 'cover'; id: string; bytes?: number[] }
  | { op: 'markdown'; text: string }
  | { op: 'automatic'; enabled?: boolean }

export async function desktop<T = void>(action: Action): Promise<T> {
  try {
    return await invoke<T>('library_action', { action })
  } catch (error) {
    throw new Error(String(error))
  }
}

export const fileUrl = (id: string) => convertFileSrc(id, 'sophia')
export async function pdfSource(id: string) {
  const size = await desktop<number>({ op: 'size', id })
  return { url: fileUrl(id) + '?size=' + size, size }
}
