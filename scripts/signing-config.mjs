import { writeFileSync } from 'node:fs'
const pubkey = process.env.SOPHIA_UPDATER_PUBLIC_KEY?.trim()
if (!pubkey) throw new Error('Set SOPHIA_UPDATER_PUBLIC_KEY before packaging.')
writeFileSync('src-tauri/release.json', JSON.stringify({
  bundle: { createUpdaterArtifacts: true },
  plugins: { updater: { pubkey } },
}))
