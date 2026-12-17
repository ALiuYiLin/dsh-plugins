import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerIslandRoutes } from '../src/server.ts'
import type { HostWebServer } from '../src/server.ts'

/** A response double that records what the route wrote. */
interface RecordedResponse {
  status: number
  headers: Record<string, string>
  body: string
}

/** Build a minimal ServerResponse double. */
function responseDouble(): { recorded: RecordedResponse; response: ServerResponse } {
  const recorded: RecordedResponse = { status: 0, headers: {}, body: '' }
  const response = {
    writeHead(status: number, headers: Record<string, string> = {}) {
      recorded.status = status
      recorded.headers = headers
    },
    end(body?: string | Buffer) {
      recorded.body = body === undefined ? '' : body.toString()
    },
  } as unknown as ServerResponse
  return { recorded, response }
}

/** Build a request double. */
function requestDouble(method: string, body = '', url = '/'): IncomingMessage {
  return {
    method,
    url,
    async *[Symbol.asyncIterator]() {
      if (body !== '') yield Buffer.from(body)
    },
  } as unknown as IncomingMessage
}

/** Build a route table and register the Host routes against it. */
function routeTable() {
  const routes = new Map<string, Parameters<HostWebServer['register']>[0]>()
  const webServer: HostWebServer = {
    register(route) {
      routes.set(route.path, route)
      return () => {}
    },
  }
  return { routes, webServer }
}

test('serves a static demo site and its relative assets', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-demo-route-'))
  const dir = join(root, 'ws', 'd-a1b2c3d4')
  await mkdir(join(dir, 'assets'), { recursive: true })
  await writeFile(join(dir, 'index.html'), '<!doctype html><link rel="stylesheet" href="assets/app.css"><h1>static demo</h1>')
  await writeFile(join(dir, 'assets', 'app.css'), 'h1 { color: red }')
  const { routes, webServer } = routeTable()
  const dispose = registerIslandRoutes(webServer, root)
  try {
    const staticRoute = routes.get('/dsh-markdown-it/demo/')
    assert.ok(staticRoute)
    const html = responseDouble()
    await staticRoute.handler(
      requestDouble('GET', '', '/dsh-markdown-it/demo/d-a1b2c3d4/index.html'),
      html.response,
    )
    assert.equal(html.recorded.status, 200)
    assert.equal(html.recorded.headers['content-type'], 'text/html; charset=utf-8')
    assert.equal(html.recorded.headers['x-content-type-options'], 'nosniff')
    assert.match(html.recorded.body, /static demo/u)

    const css = responseDouble()
    await staticRoute.handler(
      requestDouble('GET', '', '/dsh-markdown-it/demo/d-a1b2c3d4/assets/app.css'),
      css.response,
    )
    assert.equal(css.recorded.status, 200)
    assert.equal(css.recorded.headers['content-type'], 'text/css; charset=utf-8')
    assert.match(css.recorded.body, /color: red/u)

    const missing = responseDouble()
    await staticRoute.handler(
      requestDouble('GET', '', '/dsh-markdown-it/demo/d-a1b2c3d4/missing.js'),
      missing.response,
    )
    assert.equal(missing.recorded.status, 404)

    const traversal = responseDouble()
    await staticRoute.handler(
      requestDouble('GET', '', '/dsh-markdown-it/demo/d-a1b2c3d4/..%2Fsecret.txt'),
      traversal.response,
    )
    assert.equal(traversal.recorded.status, 404)
  } finally {
    dispose()
  }
})

test('serves the browser-side React compiler module', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-react-compiler-'))
  const script = join(root, 'react-compiler.js')
  await writeFile(script, 'export async function compileReactModule() { return "code" }')
  const { routes, webServer } = routeTable()
  const dispose = registerIslandRoutes(webServer, root, { reactCompilerScript: script })
  try {
    const route = routes.get('/dsh-markdown-it/react-compiler.js')
    assert.ok(route)
    const response = responseDouble()
    await route.handler(requestDouble('GET', '', '/dsh-markdown-it/react-compiler.js'), response.response)
    assert.equal(response.recorded.status, 200)
    assert.equal(response.recorded.headers['content-type'], 'text/javascript; charset=utf-8')
    assert.match(response.recorded.body, /compileReactModule/u)
  } finally {
    dispose()
  }
})

test('opens a demo by stable id through the injected opener', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-demo-open-'))
  const dir = join(root, 'ws', 'd-a1b2c3d4')
  await mkdir(dir, { recursive: true })
  const entry = join(dir, 'index.html')
  await writeFile(entry, '<h1>open me</h1>')
  const opened: string[] = []
  const { routes, webServer } = routeTable()
  const dispose = registerIslandRoutes(webServer, root, { openPath: async path => { opened.push(path) } })
  try {
    const openRoute = routes.get('/dsh-markdown-it/open')
    assert.ok(openRoute)
    const response = responseDouble()
    await openRoute.handler(requestDouble('POST', JSON.stringify({ id: 'd-a1b2c3d4' })), response.response)
    assert.equal(response.recorded.status, 200)
    assert.deepEqual(opened, [entry])
  } finally {
    dispose()
  }
})

test('refuses to open a path outside the demo root', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-demo-open-'))
  const opened: string[] = []
  const { routes, webServer } = routeTable()
  const dispose = registerIslandRoutes(webServer, root, { openPath: async path => { opened.push(path) } })
  try {
    const openRoute = routes.get('/dsh-markdown-it/open')
    assert.ok(openRoute)
    const response = responseDouble()
    await openRoute.handler(
      requestDouble('POST', JSON.stringify({ entry: join(tmpdir(), 'outside.html') })),
      response.response,
    )
    assert.equal(response.recorded.status, 403)
    assert.deepEqual(opened, [])
  } finally {
    dispose()
  }
})

test('serves Mermaid, Markmap and KaTeX font assets', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-assets-'))
  const mermaid = join(root, 'mermaid.js')
  const markmap = join(root, 'markmap.js')
  const fonts = join(root, 'fonts')
  await writeFile(mermaid, 'export default { initialize() {} }')
  await writeFile(markmap, 'export function renderMarkmap() {}')
  await mkdir(fonts, { recursive: true })
  await writeFile(join(fonts, 'KaTeX_Main-Regular.woff2'), 'wOF2test')
  const { routes, webServer } = routeTable()
  const dispose = registerIslandRoutes(webServer, root, { mermaidScript: mermaid, markmapScript: markmap, katexFonts: fonts })
  try {
    for (const [path, pattern] of [
      ['/dsh-markdown-it/mermaid.js', /initialize/u],
      ['/dsh-markdown-it/markmap.js', /renderMarkmap/u],
    ] as const) {
      const route = routes.get(path)
      assert.ok(route)
      const response = responseDouble()
      await route.handler(requestDouble('GET', '', path), response.response)
      assert.equal(response.recorded.status, 200)
      assert.equal(response.recorded.headers['content-type'], 'text/javascript; charset=utf-8')
      assert.match(response.recorded.body, pattern)
    }
    const fontRoute = routes.get('/dsh-markdown-it/katex/fonts')
    assert.ok(fontRoute)
    const font = responseDouble()
    await fontRoute.handler(
      requestDouble('GET', '', '/dsh-markdown-it/katex/fonts/KaTeX_Main-Regular.woff2'),
      font.response,
    )
    assert.equal(font.recorded.status, 200)
    assert.equal(font.recorded.headers['content-type'], 'font/woff2')
    const traversal = responseDouble()
    await fontRoute.handler(
      requestDouble('GET', '', '/dsh-markdown-it/katex/fonts/..%2Fsecret.woff2'),
      traversal.response,
    )
    assert.equal(traversal.recorded.status, 404)
  } finally {
    dispose()
  }
})
