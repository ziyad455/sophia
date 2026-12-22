import test from 'node:test'
import assert from 'node:assert/strict'
import { readPdf } from '../src/local/pdf-source.ts'
import { readFileSync } from 'node:fs'
import { validateBackupRecords } from '../src/local/validate-backup.ts'

test('web v1 fixture passes the desktop preflight', () => {
  const bytes = readFileSync(new URL('fixtures/web-v1.bin', import.meta.url))
  const header = JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32LE()).toString())
  validateBackupRecords(header.records)
  assert.equal(header.records.books[0].title, 'كتاب')
})

test('the PDF loader uses sequential offsets on both desktop schemes', async t => {
  for (const host of ['sophia://localhost', 'http://sophia.localhost']) {
    const offsets: string[] = []
    const mock = t.mock.method(globalThis, 'fetch', async (url: string) => {
      offsets.push(url)
      return new Response(new Uint8Array(offsets.length === 1 ? [1, 2] : [3]))
    })
    assert.deepEqual(new Uint8Array(await readPdf(host + '/id?size=3')), new Uint8Array([1, 2, 3]))
    assert.deepEqual(offsets, [host + '/id/0', host + '/id/2'])
    mock.mock.restore()
  }
})

test('truncated and remote documents fail without falling back to network URLs', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async () => new Response())
  await assert.rejects(readPdf('https://example.org/a?size=9'), /Unsupported/)
  assert.equal(mock.mock.callCount(), 0)
  await assert.rejects(readPdf('sophia://localhost/id?size=9'), /Incomplete/)
})
