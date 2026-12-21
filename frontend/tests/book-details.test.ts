import test from 'node:test'
import assert from 'node:assert/strict'
import { declaredLanguage, suggestDetails, titleFromFileName, usableAuthor, usableTitle } from '../src/local/book-details.ts'

test('a real PDF title and author are offered as found in the PDF', () => {
  assert.deepEqual(suggestDetails({ fileName: 'x.pdf', title: '  The  Republic ', author: 'Plato' }), {
    title: { value: 'The Republic', source: 'pdf' },
    author: { value: 'Plato', source: 'pdf' },
  })
  assert.equal(usableTitle('تهافت الفلاسفة'), 'تهافت الفلاسفة')
  assert.equal(usableAuthor('أبو حامد الغزالي'), 'أبو حامد الغزالي')
})

test('export names and placeholders fall back to the file name and never invent an author', () => {
  for (const title of ['', null, 'Untitled', 'untitled 2', 'Microsoft Word - final_v3.docx', 'thesis.pdf', '12345', 'C:\\books\\a', 'Document1']) {
    assert.equal(usableTitle(title), null, String(title))
  }
  for (const author of ['', null, 'Admin', 'user', 'Adobe Acrobat Pro', 'calibre 6.2', 'me@example.org', '-']) {
    assert.equal(usableAuthor(author), null, String(author))
  }
  assert.deepEqual(suggestDetails({ fileName: 'the_republic-plato.pdf', title: 'Microsoft Word - a.doc', author: 'Admin' }), {
    title: { value: 'The republic plato', source: 'file' },
    author: null,
  })
})

test('file names become readable titles', () => {
  assert.equal(titleFromFileName('the_republic-plato.pdf'), 'The republic plato')
  assert.equal(titleFromFileName('Being and Time - Heidegger (1).PDF'), 'Being and Time - Heidegger')
  assert.equal(titleFromFileName('Meditations.v2.pdf'), 'Meditations v2')
  assert.equal(titleFromFileName('كتاب_الشفاء.pdf'), 'كتاب الشفاء')
  assert.equal(titleFromFileName('___.pdf'), '___')
})

test('only a declared English, French or Arabic language is preselected', () => {
  assert.equal(declaredLanguage('<< /Type /Catalog /Lang (en-US) >>'), 'en')
  assert.equal(declaredLanguage('/Lang(ar)'), 'ar')
  assert.equal(declaredLanguage('/Lang (fra)'), 'fr')
  assert.equal(declaredLanguage('/Lang (de-DE)'), null)
  assert.equal(declaredLanguage('/Lang (english)'), null)
  assert.equal(declaredLanguage('no declaration'), null)
  assert.equal(declaredLanguage('/Lang (en) /Lang (ar) /Lang (ar-MA)'), 'ar')
})
