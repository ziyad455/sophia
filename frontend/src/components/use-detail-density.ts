import { useSyncExternalStore } from 'react'
import { tileDensity } from './pdf-quality'

function subscribe(update: () => void) {
  let media: MediaQueryList
  let previousDpr: number
  const watch = () => {
    media?.removeEventListener('change', watch)
    previousDpr = window.devicePixelRatio
    media = window.matchMedia(`(resolution: ${previousDpr}dppx)`)
    media.addEventListener('change', watch)
    update()
  }
  watch()
  window.addEventListener('resize', update)
  // Some embedded/emulated displays change DPR without resize or media events.
  // Only compare a scalar while visible. No layout read or render on idle ticks.
  const timer = window.setInterval(() => {
    if (!document.hidden && window.devicePixelRatio !== previousDpr) watch()
  }, 1000)
  return () => {
    media.removeEventListener('change', watch)
    window.clearInterval(timer)
    window.removeEventListener('resize', update)
  }
}

export function useDetailDensity(sourceBytes = 0) {
  const displayDensity = () => tileDensity(window.devicePixelRatio, window.innerWidth, window.innerHeight, sourceBytes)
  return useSyncExternalStore(subscribe, displayDensity)
}
