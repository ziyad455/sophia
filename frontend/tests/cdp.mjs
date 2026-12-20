import fs from 'node:fs'
import { spawn } from 'node:child_process'
export const wait = (ms) => new Promise((r) => setTimeout(r, ms))
export class RPC {
  constructor(url) {
    this.seq = 0
    this.pending = new Map()
    this.events = []
    this.ws = new WebSocket(url)
    this.ready = new Promise((r, j) => {
      this.ws.onopen = r
      this.ws.onerror = j
    })
    this.ws.onclose = () => {
      for (const p of this.pending.values()) {
        clearTimeout(p.timer)
        p.reject(new Error('browser connection closed'))
      }
      this.pending.clear()
    }
    this.ws.onmessage = (e) => {
      const m = JSON.parse(e.data)
      if (m.id) {
        const p = this.pending.get(m.id)
        if (p) {
          this.pending.delete(m.id)
          clearTimeout(p.timer)
          if (m.error) p.reject(new Error(JSON.stringify(m.error)))
          else p.resolve(m.result)
        }
      } else this.events.push(m)
    }
  }
  async send(method, params = {}, sessionId) {
    await this.ready
    if (this.ws.readyState !== WebSocket.OPEN) throw new Error('browser connection closed')
    const id = ++this.seq
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(method + ' timed out'))
      }, 90000)
      this.pending.set(id, { resolve, reject, timer })
      this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }))
    })
  }
  close() {
    this.ws.close()
  }
}
export async function chrome(dir) {
  const log = fs.openSync(dir + '/chrome.txt', 'w')
  const child = spawn(
    '/usr/bin/google-chrome',
    [
      '--headless=new',
      '--remote-debugging-port=0',
      '--user-data-dir=' + dir + '/profile',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-component-update',
      'about:blank',
    ],
    { stdio: ['ignore', log, log] },
  )
  let port
  for (let i = 0; i < 100; i++) {
    try {
      port = fs.readFileSync(dir + '/profile/DevToolsActivePort', 'utf8').split('\n')[0]
      break
    } catch {}
    await wait(100)
  }
  if (!port) throw new Error('Chrome debug port unavailable')
  const v = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json()
  return { child, rpc: new RPC(v.webSocketDebuggerUrl), version: v }
}
export function processes(root) {
  const rows = []
  for (const name of fs.readdirSync('/proc').filter((n) => /^\d+$/.test(n))) {
    try {
      const s = fs.readFileSync('/proc/' + name + '/stat', 'utf8')
      const a = s.slice(s.lastIndexOf(')') + 2).split(' ')
      rows.push({ pid: Number(name), ppid: Number(a[1]), cpuTicks: Number(a[11]) + Number(a[12]) })
    } catch {}
  }
  const ids = new Set([root])
  for (let i = 0; i < 10; i++) for (const p of rows) if (ids.has(p.ppid)) ids.add(p.pid)
  return rows
    .filter((p) => ids.has(p.pid))
    .map((p) => {
      let rss = null,
        pss = null
      try {
        const s = fs.readFileSync(`/proc/${p.pid}/status`, 'utf8')
        rss = Number(s.match(/^VmRSS:\s+(\d+)/m)?.[1] ?? 0)
        const m = fs.readFileSync(`/proc/${p.pid}/smaps_rollup`, 'utf8')
        pss = Number(m.match(/^Pss:\s+(\d+)/m)?.[1] ?? 0)
      } catch {}
      return { ...p, rssKiB: rss, pssKiB: pss }
    })
}
