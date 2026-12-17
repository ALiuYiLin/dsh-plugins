import assert from 'node:assert/strict'
import { test } from 'node:test'
import { localImageUrl } from '../../src/plugins/image.ts'

test('resolves a relative local image through the file route', () => {
  assert.equal(
    localImageUrl('images/a.png', '/work', 'http://app/'),
    'http://app/api/file?path=%2Fwork%2Fimages%2Fa.png',
  )
})

test('resolves an absolute Windows image', () => {
  assert.equal(
    localImageUrl('C:\\work\\a.png', undefined, 'http://app/'),
    'http://app/api/file?path=C%3A%5Cwork%5Ca.png',
  )
})

test('leaves remote and data images alone', () => {
  assert.equal(localImageUrl('https://example.com/a.png', '/work', 'http://app/'), undefined)
  assert.equal(localImageUrl('data:image/png;base64,AAAA', '/work', 'http://app/'), undefined)
  assert.equal(localImageUrl('//cdn.example.com/a.png', '/work', 'http://app/'), undefined)
})

test('a relative image needs both a workspace root and a document base', () => {
  assert.equal(localImageUrl('images/a.png', undefined, 'http://app/'), undefined)
  assert.equal(localImageUrl('images/a.png', '/work', undefined), undefined)
})

test('strips query and fragment suffixes before resolving', () => {
  assert.equal(
    localImageUrl('images/a.png?raw=1#top', '/work', 'http://app/'),
    'http://app/api/file?path=%2Fwork%2Fimages%2Fa.png',
  )
})
