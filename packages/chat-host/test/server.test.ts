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
  await mkdir(join(dir, 'dist', 'assets'), { recursive: true })
  await writeFile(join(dir, 'dist', 'index.html'), '<!doctype html><link rel="stylesheet" href="assets/app.css"><h1>static demo</h1>')
  await writeFile(join(dir, 'dist', 'assets', 'app.css'), 'h1 { color: red }')
  const { routes, webServer } = routeTable()
  const dispose = registerIslandRoutes(webServer, root)
  try {
    const staticRoute = routes.get('/dsh-markdown-it/demo')
    assert.ok(staticRoute)
    assert.equal(routes.has('/dsh-markdown-it/open'), false)
    const html = responseDouble()
    await staticRoute.handler(
      requestDouble('GET', '', '/dsh-markdown-it/demo/d-a1b2c3d4/dist/index.html'),
      html.response,
    )
    assert.equal(html.recorded.status, 200)
    assert.equal(html.recorded.headers['content-type'], 'text/html; charset=utf-8')
    assert.equal(html.recorded.headers['x-content-type-options'], 'nosniff')
    assert.match(html.recorded.body, /static demo/u)

    const css = responseDouble()
    await staticRoute.handler(
      requestDouble('GET', '', '/dsh-markdown-it/demo/d-a1b2c3d4/dist/assets/app.css'),
      css.response,
    )
    assert.equal(css.recorded.status, 200)
    assert.equal(css.recorded.headers['content-type'], 'text/css; charset=utf-8')
    assert.match(css.recorded.body, /color: red/u)

    const missing = responseDouble()
    await staticRoute.handler(
      requestDouble('GET', '', '/dsh-markdown-it/demo/d-a1b2c3d4/dist/missing.js'),
      missing.response,
    )
    assert.equal(missing.recorded.status, 404)

    const traversal = responseDouble()
    await staticRoute.handler(
      requestDouble('GET', '', '/dsh-markdown-it/demo/d-a1b2c3d4/dist/..%2Fsecret.txt'),
      traversal.response,
    )
    assert.equal(traversal.recorded.status, 404)

    const defaultEntry = responseDouble()
    await staticRoute.handler(
      requestDouble('GET', '', '/dsh-markdown-it/demo/d-a1b2c3d4'),
      defaultEntry.response,
    )
    assert.equal(defaultEntry.recorded.status, 200)
    assert.match(defaultEntry.recorded.body, /static demo/u)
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

test('advertises a loopback-only origin for the DSH sidebar browser', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-demo-browser-'))
  const dir = join(root, 'ws', 'd-a1b2c3d4')
  await mkdir(join(dir, 'dist'), { recursive: true })
  await writeFile(join(dir, 'dist', 'index.html'), '<h1>sidebar browser demo</h1>')
  const { routes, webServer } = routeTable()
  const dispose = registerIslandRoutes(webServer, root)
  try {
    const descriptor = routes.get('/dsh-markdown-it/demo-origin')
    assert.ok(descriptor)
    const advertised = responseDouble()
    await descriptor.handler(requestDouble('GET', '', '/dsh-markdown-it/demo-origin'), advertised.response)
    assert.equal(advertised.recorded.status, 200)
    const { origin } = JSON.parse(advertised.recorded.body) as { origin: string }
    assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/u)
    const page = await fetch(`${origin}/dsh-markdown-it/demo/d-a1b2c3d4/dist/index.html`)
    assert.equal(page.status, 200)
    assert.equal(page.headers.get('content-type'), 'text/html; charset=utf-8')
    assert.match(await page.text(), /sidebar browser demo/u)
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
