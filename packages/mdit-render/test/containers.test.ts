import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renderMarkdown } from '../src/markdown.ts'

/** Decode one island's base64 payload. */
function islandPayload(html: string): string {
  const match = /<script type="text\/plain" data-dsh-island-source>([^<]+)<\/script>/u.exec(html)
  assert.ok(match?.[1], 'the document must carry one island payload')
  return Buffer.from(match[1], 'base64').toString('utf8')
}

test('a react container renders as a react island, not as visible source', () => {
  const html = renderMarkdown('::: react\nfunction Counter() { return <b>ok</b> }\nexport default Counter\n:::\n')
  assert.match(html, /data-dsh-island-kind="react"/u)
  assert.match(islandPayload(html), /export default Counter/u)
  assert.doesNotMatch(html, /<b>ok<\/b>/u)
})

test('a tip container renders as a callout island with its Markdown body', () => {
  const html = renderMarkdown('::: tip\nA **tip**.\n:::\n')
  assert.match(html, /data-dsh-island-kind="tip"/u)
  const payload = JSON.parse(islandPayload(html)) as { title: string; html: string }
  assert.equal(payload.title, 'TIP')
  assert.match(payload.html, /<strong>tip<\/strong>/u)
})

test('a localized env title beats the default title', () => {
  const html = renderMarkdown('::: warning\ncareful\n:::\n', { containerTitles: { warning: '警告' } })
  const payload = JSON.parse(islandPayload(html)) as { title: string }
  assert.equal(payload.title, '警告')
})

test('an authored title beats the default title', () => {
  const html = renderMarkdown('::: tip Custom title\nbody\n:::\n')
  const payload = JSON.parse(islandPayload(html)) as { title: string }
  assert.equal(payload.title, 'Custom title')
})

test('an unknown container keeps its body inside a card', () => {
  const html = renderMarkdown('::: foo\nhello\n:::\n')
  assert.match(html, /data-dsh-island-kind="foo"/u)
  const payload = JSON.parse(islandPayload(html)) as { title: string; html: string }
  assert.equal(payload.title, 'foo')
  assert.match(payload.html, /hello/u)
})

test('a nested callout keeps its inner island', () => {
  const html = renderMarkdown('::: tip\nouter\n::: warning\ninner\n:::\n:::\n')
  const payload = JSON.parse(islandPayload(html)) as { html: string }
  assert.match(payload.html, /data-dsh-island-kind="warning"/u)
  const nested = /data-dsh-island-kind="warning"[\s\S]*?<script type="text\/plain" data-dsh-island-source>([^<]+)<\/script>/u.exec(payload.html)
  assert.ok(nested?.[1], 'the nested island must carry its own payload')
  const inner = JSON.parse(Buffer.from(nested[1], 'base64').toString('utf8')) as { html: string }
  assert.match(inner.html, /inner/u)
})
test('a demo container carries its path and request identity', () => {
  const html = renderMarkdown(':::demo\nindex.tsx\n:::\n', { request: { turn: 2, step: 3 } })
  assert.match(html, /data-dsh-island-kind="demo"/u)
  const payload = JSON.parse(islandPayload(html)) as { path: string; request: { turn: number; step: number } }
  assert.equal(payload.path, 'index.tsx')
  assert.deepEqual(payload.request, { turn: 2, step: 3 })
})
test('a demo container keeps its description', () => {
  const html = renderMarkdown(':::demo 一个计数器\nindex.tsx\n:::\n', { request: { turn: 1, step: 2 } })
  const payload = JSON.parse(islandPayload(html)) as { path: string; description: string }
  assert.equal(payload.path, 'index.tsx')
  assert.match(payload.description, /一个计数器/u)
})
test('a demo payload carries its loading label', () => {
  const html = renderMarkdown(':::demo\nindex.tsx\n:::\n')
  const payload = JSON.parse(islandPayload(html)) as { labels: { loading: string } }
  assert.equal(typeof payload.labels.loading, 'string')
  assert.notEqual(payload.labels.loading, '')
})
test('a mermaid container renders a diagram island', () => {
  const html = renderMarkdown(':::mermaid\ngraph TD\n  A --> B\n:::\n')
  assert.match(html, /data-dsh-island-kind="mermaid"/u)
  const payload = JSON.parse(islandPayload(html)) as { source: string }
  assert.match(payload.source, /graph TD/u)
})
