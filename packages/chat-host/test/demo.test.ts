import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createDemoId, createRequestDir, isDemoId, resolveDemoAsset, resolveDemoEntry } from '../src/demo.ts'
import { createDemoCheckTool } from '../src/demo-tool.ts'

/** Create an isolated demo root. */
async function demoRoot(): Promise<string> {
  return await mkdtemp(join(tmpdir(), 'dsh-demo-'))
}

test('creates a stable demo directory and resolves its static assets', async () => {
  const root = await demoRoot()
  const id = createDemoId()
  assert.match(id, /^d-[a-f0-9]{8}$/u)
  assert.equal(isDemoId(id), true)
  const dir = await createRequestDir(root, 'ws', id)
  await mkdir(join(dir, 'dist', 'assets'), { recursive: true })
  await writeFile(join(dir, 'dist', 'index.html'), '<!doctype html><link rel="stylesheet" href="assets/app.css">')
  await writeFile(join(dir, 'dist', 'assets', 'app.css'), 'body { color: red }')
  assert.equal(await resolveDemoEntry({ root, path: id }), join(dir, 'dist', 'index.html'))
  assert.equal(await resolveDemoEntry({ root, path: `${id}/dist/index.html` }), join(dir, 'dist', 'index.html'))
  assert.equal(await resolveDemoAsset(root, id, ''), join(dir, 'dist', 'index.html'))
  assert.equal(await resolveDemoAsset(root, id, 'dist/assets/app.css'), join(dir, 'dist', 'assets', 'app.css'))
})

test('accepts an absolute index.html and rejects other entry files', async () => {
  const root = await demoRoot()
  const dir = await createRequestDir(root, 'ws', 'd-abc123')
  await mkdir(join(dir, 'dist'), { recursive: true })
  await writeFile(join(dir, 'dist', 'index.html'), '<h1>ok</h1>')
  await writeFile(join(dir, 'index.tsx'), 'export default 1')
  assert.equal(await resolveDemoEntry({ root, path: join(dir, 'dist', 'index.html') }), join(dir, 'dist', 'index.html'))
  await assert.rejects(() => resolveDemoEntry({ root, path: 'd-abc123/index.tsx' }), /index\.html/u)
  await assert.rejects(() => resolveDemoEntry({ root, path: '../../etc/passwd' }), /invalid/u)
})

test('demo_check prepares a static site and validates its index.html', async () => {
  const root = await demoRoot()
  const tool = createDemoCheckTool(root)
  const exec = {
    agent: {
      session: {
        header: { cwd: join(tmpdir(), 'my-project') },
      },
    },
  }
  const prepared = await tool.execute({}, exec)
  assert.equal(prepared.ok, true)
  assert.match(prepared.id ?? '', /^d-[a-f0-9]{8}$/u)
  assert.match(prepared.dir, /my-project[\\/]d-[a-f0-9]{8}$/u)
  const missing = await tool.execute({ id: prepared.id, path: 'dist/index.html' }, exec)
  assert.equal(missing.ok, false)
  await mkdir(join(prepared.dir, 'dist'), { recursive: true })
  await writeFile(join(prepared.dir, 'dist', 'index.html'), '<!doctype html><h1>built site</h1>')
  const checked = await tool.execute({ id: prepared.id, path: 'dist/index.html' }, exec)
  assert.equal(checked.ok, true)
  assert.match(checked.entry ?? '', /index\.html$/u)
  const rendered = tool.output.render({}, checked)
  assert.match(rendered[0]?.text ?? '', /:::demo\nd-[a-f0-9]{8}\n:::/u)
  const resolved = await resolveDemoEntry({ root, path: prepared.id ?? '' })
  assert.equal(resolved, checked.entry)
})
