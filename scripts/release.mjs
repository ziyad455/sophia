import { readFileSync, readdirSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { join } from 'node:path'
import { strict as assert } from 'node:assert'

const { version } = JSON.parse(readFileSync('package.json'))
const cargo = readFileSync('src-tauri/Cargo.toml', 'utf8')
assert.match(version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/)
if (process.argv[2] === 'sync') {
  writeFileSync('src-tauri/Cargo.toml', cargo.replace(/^version = ".*"$/m, 'version = "' + version + '"'))
  process.exit(0)
}
assert.equal(cargo.match(/^version = "(.*)"$/m)[1], version)
const tag = 'v' + version
if (process.env.GITHUB_REF_TYPE === 'tag') assert.equal(process.env.GITHUB_REF_NAME, tag)
if (process.argv[2] !== 'draft') process.exit(0)

mkdirSync('release', { recursive: true })
const platforms = {}
for (const [target, label, formats] of [
  ['windows-x86_64', 'Windows-x64', ['exe']],
  ['linux-x86_64', 'Linux-x64', ['AppImage', 'deb', 'rpm']],
  ['linux-aarch64', 'Linux-ARM64', ['AppImage', 'deb', 'rpm']],
]) {
  const folder = join('artifacts', target)
  const files = readdirSync(folder, { recursive: true })
  for (const extension of formats) {
    const matches = files.filter(file => file.endsWith('.' + extension))
    assert.equal(matches.length, 1, target + ' ' + extension)
    const input = join(folder, matches[0])
    const name = 'Sophia-' + version + '-' + label + '.' + extension
    copyFileSync(input, join('release', name))
    if (extension === 'exe' || extension === 'AppImage') {
      const signature = readFileSync(input + '.sig', 'utf8').trim()
      assert.ok(signature)
      copyFileSync(input + '.sig', join('release', name + '.sig'))
      platforms[target] = { signature, url: 'https://github.com/ziyad455/sophia/releases/download/' + tag + '/' + name }
    }
  }
}
writeFileSync('release/latest.json', JSON.stringify({ version, platforms, pub_date: new Date().toISOString() }, null, 2))
const hashes = []
for (const name of readdirSync('release').sort()) {
  if (name === 'SHA256SUMS') continue
  const hash = createHash('sha256')
  for await (const bytes of createReadStream(join('release', name))) hash.update(bytes)
  hashes.push(hash.digest('hex') + '  ' + name)
}
writeFileSync('release/SHA256SUMS', hashes.join('\n') + '\n')
