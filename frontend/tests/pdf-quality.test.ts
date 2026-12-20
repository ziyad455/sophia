import test from 'node:test'
import assert from 'node:assert/strict'
import { previewScale, tileDensity } from '../src/components/pdf-quality.ts'

test('oversized page boxes do not allocate full resolution previews', () => {
  assert.equal(previewScale(595, 842, 0.5), 0.5)
  assert.equal(previewScale(595, 842, 2), 1)
  for (const [w, h] of [
    [6000, 8000],
    [18000, 300],
    [300, 18000],
  ]) {
    const scale = previewScale(w, h, 2)
    assert.ok(w * h * scale ** 2 <= 600001)
    assert.ok(Math.max(w, h) * scale <= 1536)
  }
})

test('detail sampling follows density within the viewport allowance', () => {
  assert.equal(tileDensity(1, 1280, 800), 2)
  assert.equal(tileDensity(2, 1440, 900), 2)
  assert.equal(tileDensity(3, 390, 840), 3)
  assert.equal(tileDensity(5, 390, 840), 3)
  assert.ok(tileDensity(2, 3840, 2160) < 2)
  assert.equal(tileDensity(1, 7680, 4320), 1)
})

test('large PDFs keep native detail but skip extra supersampling', () => {
  assert.equal(tileDensity(1, 1440, 1050, 482302814), 1)
  assert.equal(tileDensity(2, 1440, 1050, 482302814), 2)
})
