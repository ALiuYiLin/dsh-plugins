import assert from 'node:assert/strict'
import { test } from 'node:test'
import { demoEntryUrl, openDemoInSidebar, setDemoSidebarRight } from '../src/view/demo-open.ts'

test('opens the built demo on the Host demo origin in the DSH sidebar browser', async () => {
  const previousFetch = globalThis.fetch
  ;(globalThis as { fetch?: unknown }).fetch = async () => new Response(
    JSON.stringify({ origin: 'http://127.0.0.1:45678' }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  )
  try {
    const calls: { kind: string; url: string | undefined }[] = []
    setDemoSidebarRight({
      openTab(kind, options) {
        calls.push({ kind, url: options?.params?.url })
      },
    })
    assert.equal(
      demoEntryUrl('http://127.0.0.1:45678', 'd-a1b2c3d4'),
      'http://127.0.0.1:45678/dsh-markdown-it/demo/d-a1b2c3d4/dist/index.html',
    )
    assert.equal(await openDemoInSidebar('d-a1b2c3d4'), true)
    assert.deepEqual(calls, [{
      kind: 'browser',
      url: 'http://127.0.0.1:45678/dsh-markdown-it/demo/d-a1b2c3d4/dist/index.html',
    }])
    setDemoSidebarRight(undefined)
    assert.equal(await openDemoInSidebar('d-a1b2c3d4'), false)
  } finally {
    setDemoSidebarRight(undefined)
    ;(globalThis as { fetch?: unknown }).fetch = previousFetch
  }
})
