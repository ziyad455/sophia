import { getCurrentWindow } from '@tauri-apps/api/window'
import { useCallback, useEffect, useState } from 'react'

type Options = { onFullscreenChange?: (fullscreen: boolean) => void }

export function useReaderFullscreen({ onFullscreenChange }: Options = {}) {
  const [readerElement, readerRootRef] = useState<HTMLElement | null>(null)
  const [isFullscreen, setFullscreen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const clearError = useCallback(() => setError(null), [])
  const change = useCallback(async (active: boolean) => {
    try {
      await getCurrentWindow().setFullscreen(active)
      setFullscreen(active)
      setError(null)
      onFullscreenChange?.(active)
    } catch {
      setError('Could not change fullscreen mode.')
    }
  }, [onFullscreenChange])
  useEffect(() => {
    if (!isFullscreen) return
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') void change(false)
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [isFullscreen, change])
  useEffect(() => () => { void getCurrentWindow().setFullscreen(false).catch(() => {}) }, [])
  return {
    readerRootRef, readerElement, isSupported: true, isFullscreen, error, clearError,
    enterFullscreen: () => change(true),
  }
}
