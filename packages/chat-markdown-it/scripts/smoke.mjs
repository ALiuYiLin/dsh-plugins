/**
 * Execute the built browser bundle outside a browser to prove the module
 * loader wrapper, the exported plugin shape, the Slot registration, and the
 * rendered row are what the Harness kernel expects.
 *
 * React and `react-dom/server` are the real packages: the browser half must
 * render under a real hook dispatcher, not a hand-written stub.
 */
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')

const packageDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const packageJson = JSON.parse(await readFile(path.join(packageDir, 'package.json'), 'utf8'))
const bundle = await readFile(path.join(packageDir, 'lib', 'client.js'), 'utf8')
const mermaidArtifact = await readFile(path.join(packageDir, 'lib', 'mermaid.js'), 'utf8')
assert.ok(mermaidArtifact.length > 1000, 'the lazily served Mermaid module must ship')
const katexFonts = await readdir(path.join(packageDir, 'lib', 'assets', 'katex', 'fonts'))
assert.ok(katexFonts.some(name => name.endsWith('.woff2')), 'KaTeX fonts must ship')
const markmapArtifact = await readFile(path.join(packageDir, 'lib', 'markmap.js'), 'utf8')
assert.ok(markmapArtifact.includes('renderMarkmap'), 'the lazily served Markmap module must ship')
const reactCompilerArtifact = await readFile(path.join(packageDir, 'lib', 'react-compiler.js'), 'utf8')
assert.ok(reactCompilerArtifact.length > 1000, 'the lazily served browser TSX compiler must ship')

const styleTags = []
const localeRegistrations = []
const slotRegistrations = []

globalThis.document = {
  compatMode: 'CSS1Compat',
  createElement: () => ({ dataset: {}, textContent: '', remove() {} }),
  head: { appendChild: (tag) => { styleTags.push(tag) } },
}

let registered = null
globalThis.window = {
  __ModuleLoader__: {
    load: ({ id, factory }) => {
      registered = {
        id,
        module: factory(specifier => specifier === 'react' ? React : require(specifier)),
      }
    },
  },
  open: () => {},
}

new Function(bundle)()

assert.ok(registered, 'the bundle must register through window.__ModuleLoader__.load')
assert.equal(registered.id, packageJson.name, 'the module id must equal the package name')
assert.equal(typeof registered.module.apply, 'function', 'the bundle must export apply')
assert.deepEqual(registered.module.inject, ['slots', 'locale'], 'the bundle must declare its client services')

const cleanup = []
registered.module.apply({
  slots: {
    inject: (name, factory) => {
      assert.equal(name, 'conversation.chat.node')
      factory()
      return () => {}
    },
    register: (options, component) => {
      slotRegistrations.push({ options, component })
      return () => {}
    },
  },
  locale: {
    register: (namespace, dictionaries) => {
      localeRegistrations.push({ namespace, locales: Object.keys(dictionaries) })
      return () => {}
    },
  },
  effect: (callback) => {
    const dispose = callback()
    if (typeof dispose === 'function') cleanup.push(dispose)
    return () => {}
  },
})

assert.equal(styleTags.length, 14, 'every bundled stylesheet must be installed')
for (const tag of styleTags) {
  assert.equal(tag.dataset.plugin, packageJson.name, 'every stylesheet must name its plugin')
  assert.ok(
    String(tag.dataset.pluginCss ?? '').startsWith(`${packageJson.name}/`),
    'every stylesheet must keep its own id',
  )
  assert.ok(String(tag.textContent).length > 0, 'every stylesheet must carry content')
}
assert.ok(
  styleTags.some(tag => String(tag.textContent).includes('.dsh-mdit')),
  'the installed sheets must be scoped to the row root',
)
assert.deepEqual(localeRegistrations, [{ namespace: 'chat-markdown-it', locales: ['en', 'zh'] }])
assert.equal(slotRegistrations.length, 1, 'the renderer must register exactly one Slot cell')
const [{ options, component }] = slotRegistrations
assert.deepEqual(options, {
  name: 'conversation.chat.node',
  key: 'assistant-step',
  priority: -1,
  locale: 'chat-markdown-it',
})
assert.ok(
  typeof component === 'function' || (component !== null && typeof component === 'object'),
  'the Slot cell must receive a renderable component',
)

for (const dispose of cleanup) dispose()
assert.equal(typeof cleanup[0], 'function', 'registration resources must be disposable')

const t = key => `t:${key}`
const render = node => renderToStaticMarkup(React.createElement(component, { node, t }))

const settled = render({
  kind: 'assistant-step',
  data: {
    status: 'settled',
    turn: 1,
    step: 1,
    time: 0,
    blocks: [
      { kind: 'reasoning', text: '**Plan** the answer' },
      { kind: 'text', text: '# Answer\n\n| a | b |\n| - | - |\n| 1 | 2 |' },
      { kind: 'image', attachment: { id: 'image:1' } },
      { kind: 'tool-call', callId: 'call:1', name: 'read', argsRaw: '{"path":"a"}' },
    ],
  },
})

assert.match(settled, /data-dsh-markdown-it=""/u, 'the row must carry its root marker')
assert.match(settled, /<h1>Answer<\/h1>/u, 'prose must render through markdown-it')
assert.match(settled, /<table tabindex="0">/u, 'prose must keep the GFM table')
assert.match(settled, /<details class="dsh-mdit-think">/u, 'reasoning must render as a disclosure')
assert.match(settled, /Plan the answer/u, 'the reasoning summary must use the first line')
assert.match(settled, /t:imageLoading/u, 'an image block must show the loader placeholder')
assert.doesNotMatch(settled, /call:1/u, 'tool heads must not render as prose')
assert.doesNotMatch(settled, /t:stopped/u, 'a settled reply has no stopped marker')

const interrupted = render({
  kind: 'assistant-step',
  data: { status: 'interrupted', turn: 1, step: 1, time: 0, blocks: [] },
})
assert.match(interrupted, /t:stopped/u, 'an interrupted reply must keep the stopped marker')

const reasoningOnly = renderToStaticMarkup(React.createElement(component, {
  node: {
    kind: 'assistant-step',
    data: {
      status: 'running',
      turn: 1,
      step: 1,
      time: 0,
      blocks: [
        { kind: 'reasoning', text: 'thinking' },
        { kind: 'text', text: 'reply' },
      ],
    },
  },
  groupPart: 'reasoning',
  t,
}))
assert.match(reasoningOnly, /thinking/u, 'the reasoning occurrence must draw the think block')
assert.doesNotMatch(reasoningOnly, /reply/u, 'the reasoning occurrence must not draw the reply')

console.log('browser bundle smoke test passed')







