import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renderMarkdown } from './markdown.ts'

test('renders GFM headings, tables, and strikethrough', () => {
  const html = renderMarkdown('# Title\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n~~gone~~')
  assert.match(html, /<h1>Title<\/h1>/u)
  assert.match(html, /<table>/u)
  assert.match(html, /<s>gone<\/s>/u)
})

test('escapes raw HTML instead of rendering it', () => {
  const html = renderMarkdown('<script>alert(1)</script>')
  assert.doesNotMatch(html, /<script>/u)
  assert.match(html, /&lt;script&gt;/u)
})

test('keeps safe links and drops script destinations', () => {
  assert.match(renderMarkdown('[docs](https://example.com/a)'), /href="https:\/\/example\.com\/a"/u)
  assert.doesNotMatch(renderMarkdown('[x](javascript:alert(1))'), /href="javascript:/u)
})

test('keeps a single tilde literal', () => {
  const html = renderMarkdown('10~20')
  assert.match(html, /10~20/u)
  assert.doesNotMatch(html, /<s>/u)
})
