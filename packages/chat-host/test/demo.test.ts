import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildDemo, createRequestDir, requestId, resolveDemoEntry } from '../src/demo.ts'
import { createDemoCheckTool } from '../src/demo-tool.ts'

/** Create an isolated demo root. */
async function demoRoot(): Promise<string> {
  return await mkdtemp(join(tmpdir(), 'dsh-demo-'))
}

test('bundles a demo with a relative component import and a CSS import', async () => {
  const root = await demoRoot()
  const dir = await createRequestDir(root, 'ws', requestId(1, 2))
  await writeFile(join(dir, 'label.tsx'), 'export function Label() { return <span>hello demo</span> }')
  await writeFile(join(dir, 'style.css'), '.demo { color: red }')
  await writeFile(join(dir, 'index.tsx'), [
    "import { Label } from './label'",
    "import './style.css'",
    'export default function Demo() { return <div className="demo"><Label /></div> }',
  ].join('\n'))
  const entry = await resolveDemoEntry({ root, path: 'index.tsx', turn: 1, step: 2 })
  const built = await buildDemo(entry)
  assert.equal(built.ok, true)
  if (!built.ok) return
  assert.match(built.code, /hello demo/u)
  assert.match(built.code, /data-dsh-demo-css/u)
  assert.match(built.code, /__dshMarkdownIslandRuntime/u)
  assert.doesNotMatch(built.code, /from "\.\/label"/u)
})

test('bundles a demo that imports React', async () => {
  const root = await demoRoot()
  const dir = await createRequestDir(root, 'ws', requestId(1, 3))
  await writeFile(join(dir, 'index.tsx'), [
    "import { useState } from 'react'",
    'export default function Demo() { const [n] = useState(1); return <b>{n}</b> }',
  ].join('\n'))
  const entry = await resolveDemoEntry({ root, path: 'index.tsx', turn: 1, step: 3 })
  assert.equal(await buildDemo(entry).then(built => built.ok), true)
})

test('rejects react-dom imports with a clear diagnostic', async () => {
  const root = await demoRoot()
  const dir = await createRequestDir(root, 'ws', requestId(1, 4))
  await writeFile(join(dir, 'index.tsx'), [
    "import { createPortal } from 'react-dom'",
    'export default function Demo() { return <b>{String(createPortal)}</b> }',
  ].join('\n'))
  const entry = await resolveDemoEntry({ root, path: 'index.tsx', turn: 1, step: 4 })
  const built = await buildDemo(entry)
  assert.equal(built.ok, false)
  if (built.ok) return
  assert.match(built.errors.map(error => error.text).join('\n'), /react-dom is not available/u)
})

test('an absolute entry escapes the demo root', async () => {
  const root = await demoRoot()
  await assert.rejects(
    () => resolveDemoEntry({ root, path: join(tmpdir(), 'elsewhere.tsx') }),
    /escapes the demo root/u,
  )
})

test('a relative path needs the request identity', async () => {
  const root = await demoRoot()
  await assert.rejects(() => resolveDemoEntry({ root, path: 'index.tsx' }), /turn and step/u)
})

test('a relative path resolves under the matching request directory', async () => {
  const root = await demoRoot()
  const dir = await createRequestDir(root, 'ws', requestId(3, 4))
  await writeFile(join(dir, 'index.tsx'), 'export default function Demo() { return <b>x</b> }')
  const entry = await resolveDemoEntry({ root, path: 'index.tsx', turn: 3, step: 4 })
  assert.equal(entry, join(dir, 'index.tsx'))
})

test('a stable demo id resolves without the request identity', async () => {
  const root = await demoRoot()
  const dir = await createRequestDir(root, 'ws', 'd-abc123')
  await writeFile(join(dir, 'index.tsx'), 'export default function Demo() { return <b>x</b> }')
  const entry = await resolveDemoEntry({ root, path: 'd-abc123' })
  assert.equal(entry, join(dir, 'index.tsx'))
  assert.equal(await resolveDemoEntry({ root, path: 'd-abc123/index.tsx' }), join(dir, 'index.tsx'))
})

test('demo_check prepares a stable id and compiles through it', async () => {
  const root = await demoRoot()
  const tool = createDemoCheckTool(root)
  const exec = {
    agent: {
      session: {
        header: { cwd: join(tmpdir(), 'my-project') },
        snapshotEvents: () => [
          { type: 'turn/start', data: { turn: 2 } },
          { type: 'step/start', data: { turn: 2, step: 3 } },
        ],
      },
    },
  }
  const prepared = await tool.execute({}, exec)
  assert.equal(prepared.ok, true)
  assert.match(prepared.id ?? '', /^d-[a-f0-9]{8}$/u)
  assert.match(prepared.dir, /my-project[\\/]d-[a-f0-9]{8}$/u)
  await writeFile(join(prepared.dir, 'index.tsx'), 'export default function Demo() { return <b>ok</b> }')
  const checked = await tool.execute({ id: prepared.id, path: 'index.tsx' }, exec)
  assert.equal(checked.ok, true)
  assert.match(checked.entry ?? '', /index\.tsx$/u)
  const rendered = tool.output.render({}, checked)
  assert.match(rendered[0]?.text ?? '', /:::demo\nd-[a-f0-9]{8}\n:::/u)
  const resolved = await resolveDemoEntry({ root, path: prepared.id ?? '' })
  assert.equal(resolved, checked.entry)
})
