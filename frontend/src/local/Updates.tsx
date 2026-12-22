import { invoke } from '@tauri-apps/api/core'
import { useEffect, useState } from 'react'
import { desktop } from './desktop'

let startup: Promise<string | null> | undefined
const check = (install?: string) => invoke<string | null>('update', { install })

export function Updates({ blocked }: { blocked: boolean }) {
  const [enabled, setEnabled] = useState(true)
  const [status, setStatus] = useState('')
  const [version, setVersion] = useState('')
  const [busy, setBusy] = useState(false)

  function show(result: string | null) {
    setStatus(result ? 'Update available · ' + result : 'Sophia is up to date.')
    setVersion(result && !result.includes(' · ') ? result : '')
  }
  useEffect(() => {
    let active = true
    void desktop<boolean>({ op: 'automatic' }).then(async automatic => {
      if (!active) return
      setEnabled(automatic)
      if (!automatic) return
      const first = !startup
      startup ??= check()
      const available = await startup
      if (active && available) {
        show(available)
        if (first) alert('Sophia ' + available + ' is available. Open Library settings for updates.')
      }
    }).catch(() => {})
    return () => { active = false }
  }, [])

  async function run(install?: string) {
    if (install && !confirm('Install Sophia ' + install + ' and restart now?')) return
    setBusy(true)
    try { show(await check(install)) }
    catch (error) { setStatus('Update unavailable. ' + String(error)) }
    finally { setBusy(false) }
  }

  return <>
    <h3>Updates</h3>
    <label><input type="checkbox" checked={enabled} onChange={() => {
      void desktop<boolean>({ op: 'automatic', enabled: !enabled }).then(setEnabled, () => setStatus('Could not save update settings.'))
    }} /> Check automatically at startup</label>
    <div className="flex gap-3">
      <button disabled={busy || blocked} onClick={() => void run()}>Check for updates</button>
      {version && <button disabled={busy || blocked} onClick={() => void run(version)}>Install and restart</button>}
    </div>
    <p role="status">{busy ? 'Contacting GitHub…' : status}</p>
  </>
}
