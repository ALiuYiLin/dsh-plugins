import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

test('fixes the registry install minimum version and keeps runtime dependencies empty', async () => {
  const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')) as {
    readonly version: string
    readonly engines?: Record<string, string>
    readonly dependencies?: Record<string, string>
  }
  const [major = 0, minor = 0] = manifest.version.split('.').map(Number)
  assert.ok(major > 0 || minor >= 12, `versions before 0.12.0 require an esbuild runtime dependency: ${manifest.version}`)
  assert.equal(manifest.engines?.dsh, '^0.4.0-rc.2')
  assert.deepEqual(manifest.dependencies ?? {}, {})
})
