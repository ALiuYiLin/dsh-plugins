import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

test('declares the validated DSH runtime range and keeps runtime dependencies empty', async () => {
  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')) as {
    readonly engines?: Record<string, string>
    readonly dependencies?: Record<string, string>
  }
  assert.equal(manifest.engines?.dsh, '^0.4.0-rc.2')
  assert.deepEqual(manifest.dependencies ?? {}, {})
})
