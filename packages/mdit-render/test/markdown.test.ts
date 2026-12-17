import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renderMarkdown } from '../src/markdown.ts'
import { DEFAULT_FENCE_LABELS, renderFenceHtml } from '../src/plugins/fence.ts'

test('renders GFM headings, tables, and strikethrough', () => {
  const html = renderMarkdown('# Title\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n~~gone~~')
  assert.match(html, /<h1>Title<\/h1>/u)
  assert.match(html, /<table tabindex="0">/u)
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

test('renders task list items as disabled checkboxes', () => {
  const html = renderMarkdown('- [x] done\n- [ ] open')
  assert.match(html, /class="task-list-item-checkbox"/u)
  assert.match(html, /type="checkbox"/u)
  assert.match(html, /checked/u)
  assert.match(html, /disabled/u)
})

test('renders footnotes with a trailing section', () => {
  const html = renderMarkdown('A claim.[^one]\n\n[^one]: The note.')
  assert.match(html, /class="footnote-ref"/u)
  assert.match(html, /<section class="footnotes">/u)
  assert.match(html, /The note\./u)
})

test('renders CJK-adjacent emphasis', () => {
  assert.match(renderMarkdown('针对**“重连速度”**，'), /<strong>“重连速度”<\/strong>/u)
  assert.match(renderMarkdown('**注意：**内容'), /<strong>注意：<\/strong>内容/u)
})

test('tags absolute links for a separate tab', () => {
  const html = renderMarkdown('[site](https://example.com)')
  assert.match(html, /target="_blank"/u)
  assert.match(html, /rel="noreferrer noopener"/u)
})

test('renders a fenced block through the shared code-block wrapper', () => {
  const html = renderMarkdown('```ts\nconst a: number = 1\n```')
  assert.match(html, /<div class="language-ts">/u)
  assert.match(html, /<span class="lang">ts<\/span>/u)
  assert.match(html, /data-dsh-mdit-copy/u)
  assert.match(html, /<pre class="shiki[^"]*"/u)
  assert.match(html, /--shiki-light:/u)
  assert.match(html, /--shiki-dark:/u)
})

test('falls back to plain escaped code outside the bundled grammar set', () => {
  const html = renderMarkdown('```not-a-language\n<b>&\n```')
  assert.match(html, /<div class="language-not-a-language">/u)
  assert.match(html, /<pre class="shiki-plain"><code>&lt;b&gt;&amp;/u)
  assert.doesNotMatch(html, /<pre class="shiki shiki-themes/u)
})

test('uses the copy labels supplied through env', () => {
  const html = renderMarkdown('```js\nlet a = 1\n```', { copyLabel: '复制代码', copiedLabel: '已复制' })
  assert.match(html, /title="复制代码"/u)
  assert.match(html, /data-copied="已复制"/u)
})
test('renders a jsx fence as ordinary code, not an author component', () => {
  const html = renderMarkdown('```jsx\nconst [n] = useState(1)\nreturn <b>{n}</b>\n```')
  assert.match(html, /class="language-jsx"/u)
  assert.match(html, /&lt;b&gt;/u)
  assert.doesNotMatch(html, /data-dsh-island-kind="react"/u)
})
test('a fence can omit its copy button while keeping the wrapper', () => {
  const html = renderFenceHtml('const x = 1', 'ts', DEFAULT_FENCE_LABELS, { copy: false })
  assert.match(html, /class="language-ts"/u)
  assert.match(html, /class="lang"/u)
  assert.doesNotMatch(html, /data-dsh-mdit-copy/u)
})
test('renders a mermaid fence as ordinary code, not a diagram', () => {
  const html = renderMarkdown('```mermaid\ngraph TD\n  A --> B\n```')
  assert.match(html, /class="language-mermaid"/u)
  assert.doesNotMatch(html, /data-dsh-island-kind="mermaid"/u)
})
test('renders inline and block math with KaTeX', () => {
  assert.match(renderMarkdown('$E=mc^2$'), /class="katex"/u)
  assert.match(renderMarkdown('$$\n\\frac{1}{2}\n$$'), /katex-display/u)
})

test('renders a math fence as ordinary code, not display math', () => {
  const html = renderMarkdown('```math\nx^2\n```')
  assert.match(html, /class="language-math"/u)
  assert.doesNotMatch(html, /katex-display/u)
})

test('an invalid formula renders error text instead of throwing', () => {
  assert.match(renderMarkdown('$\\frac{1}$'), /katex-error/u)
})
test('tags local file links with their line suffix', () => {
  const html = renderMarkdown('[open](./src/a.ts#L12)')
  assert.match(html, /data-dsh-file-link="\.%2Fsrc%2Fa\.ts"/u)
  assert.match(html, /data-dsh-file-line="12"/u)
  assert.match(html, /title="\.\/src\/a\.ts"/u)
})

test('rewrites local image sources through the file route', () => {
  const previous = Reflect.get(globalThis, 'document')
  Reflect.set(globalThis, 'document', { baseURI: 'http://app/' })
  try {
    const html = renderMarkdown('![a](images/x.png)', { cwd: '/work' })
    assert.match(html, /src="http:\/\/app\/api\/file\?path=%2Fwork%2Fimages%2Fx\.png"/u)
    assert.match(html, /data-dsh-local-image/u)
  } finally {
    if (previous === undefined) Reflect.deleteProperty(globalThis, 'document')
    else Reflect.set(globalThis, 'document', previous)
  }
})
test('renders a markmap container as a markmap island', () => {
  const html = renderMarkdown(':::markmap\n# Root\n- A\n- B\n:::')
  assert.match(html, /data-dsh-island-kind="markmap"/u)
})

test('renders a markmap fence as ordinary code, not a mindmap', () => {
  const html = renderMarkdown('```markmap\n# Root\n- A\n```')
  assert.match(html, /class="language-markmap"/u)
  assert.doesNotMatch(html, /data-dsh-island-kind="markmap"/u)
})
