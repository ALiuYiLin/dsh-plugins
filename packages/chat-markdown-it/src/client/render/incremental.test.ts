import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { IncrementalFrame } from './incremental.ts'
import { IncrementalMarkdownRenderer } from './incremental.ts'
import { renderMarkdown } from './markdown.ts'

/** Concatenate one frame's block HTML into the document HTML. */
function html(frame: IncrementalFrame): string {
  return frame.blocks.map(block => block.html).join('')
}

/**
 * Render every prefix of a document through one streaming instance and
 * compare each frame with a full render of the same prefix.
 */
function expectPrefixesMatchFullRender(document: string): IncrementalMarkdownRenderer {
  const renderer = new IncrementalMarkdownRenderer()
  for (let length = 1; length <= document.length; length += 1) {
    const prefix = document.slice(0, length)
    assert.equal(html(renderer.render(prefix)), renderMarkdown(prefix), `prefix of ${length} characters`)
  }
  return renderer
}

const MIXED = [
  '# Heading',
  '',
  'A paragraph with **bold** and `code`.',
  '',
  '| a | b |',
  '| - | - |',
  '| 1 | 2 |',
  '',
  '- one',
  '- two',
  '',
  '> quote',
  '',
  '```js',
  'const a = "<b> & \\"quoted\\""',
  'const b = 2',
  '```',
  '',
  'Closing paragraph.',
  '',
].join('\n')

test('every prefix of a mixed document matches a full render', () => {
  expectPrefixesMatchFullRender(MIXED)
})

test('every prefix of a CRLF document matches a full render', () => {
  expectPrefixesMatchFullRender('# CRLF\r\n\r\nfirst\r\n\r\n```\r\ncode\r\n```\r\n\r\ndone\r\n')
})

test('every prefix of a growing unclosed fence matches a full render', () => {
  const body = Array.from({ length: 40 }, (_, index) => `const v${index} = ${index} < 10 && "ok"`)
  expectPrefixesMatchFullRender(`Intro paragraph.\n\n\`\`\`ts\n${body.join('\n')}\n\`\`\`\n\nAfter the fence.\n`)
})

test('an indented fence falls back to the ordinary tail parse', () => {
  expectPrefixesMatchFullRender('  ```js\n  const a = 1\n  const b = 2\n')
})

test('frozen blocks keep their identity while the tail grows', () => {
  const renderer = new IncrementalMarkdownRenderer()
  const first = renderer.render('one\n\ntwo\n\nthree\n\nfour')
  const frozen = first.blocks.slice(0, -2)
  assert.ok(frozen.length > 0, 'the fixture must freeze at least one block')
  const second = renderer.render('one\n\ntwo\n\nthree\n\nfour\n\nfive')
  for (const block of frozen) {
    assert.ok(second.blocks.includes(block), 'a frozen block must be reused by identity')
  }
})

test('non-append input discards the frozen prefix', () => {
  const renderer = new IncrementalMarkdownRenderer()
  renderer.render('one\n\ntwo\n\nthree\n\nfour')
  const frame = renderer.render('replaced\n\ntext')
  assert.equal(html(frame), renderMarkdown('replaced\n\ntext'))
  assert.equal(frame.generation, 1)
})

test('re-rendering the same text returns the same frame', () => {
  const renderer = new IncrementalMarkdownRenderer()
  const first = renderer.render('# A\n\nb')
  assert.equal(renderer.render('# A\n\nb'), first)
})

test('empty and whitespace-only input render nothing', () => {
  const renderer = new IncrementalMarkdownRenderer()
  assert.equal(html(renderer.render('')), '')
  assert.equal(html(renderer.render('\n\n')), renderMarkdown('\n\n'))
})
test('every prefix of a jsx fence matches a full render', () => {
  expectPrefixesMatchFullRender('前文\n\n```jsx\nconst [n, setN] = useState(0)\nreturn <button onClick={() => setN(n + 1)}>{n}</button>\n```\n\n后文\n')
})
test('every prefix of a document with containers matches a full render', () => {
  expectPrefixesMatchFullRender('前文\n\n::: tip\n提示 **内容**\n:::\n\n::: react\nfunction A() { return <i>a</i> }\nexport default A\n:::\n\n后文\n')
})
test('every prefix of a document with a demo container matches a full render', () => {
  expectPrefixesMatchFullRender('前文\n\n:::demo\nindex.tsx\n:::\n\n后文\n')
})
test('every prefix of a mermaid fence matches a full render', () => {
  expectPrefixesMatchFullRender('前文\n\n```mermaid\ngraph TD\n  A --> B\n```\n\n后文\n')
})
test('every prefix of a document with math matches a full render', () => {
  expectPrefixesMatchFullRender('前文\n\n$E=mc^2$\n\n$$\n\\frac{1}{2}\n$$\n\n后文\n')
})

test('every prefix of a math fence matches a full render', () => {
  expectPrefixesMatchFullRender('前文\n\n```math\ny = x^2\n```\n\n后文\n')
})
