import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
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

/**
 * Build a minimal ServerResponse double.
 * @returns the recorded response and the object handed to the route.
 */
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

/**
 * Build a request double whose body is the JSON value.
 * @param method - HTTP method.
 * @param body - JSON body text.
 * @param url - request target.
 * @returns the request double.
 */
function requestDouble(method: string, body = '', url = '/'): IncomingMessage {
  return {
    method,
    url,
    async *[Symbol.asyncIterator]() {
      if (body !== '') yield Buffer.from(body)
    },
  } as unknown as IncomingMessage
}

test('compiles one component and serves the module to the page', async () => {
  const routes = new Map<string, Parameters<HostWebServer['register']>[0]>()
  const webServer: HostWebServer = {
    register(route) {
      routes.set(route.path, route)
      return () => {}
    },
  }
  const dispose = registerIslandRoutes(webServer, tmpdir())
  try {
    const compileRoute = routes.get('/dsh-markdown-it/compile')
    assert.ok(compileRoute)
    const compileRequest = requestDouble('POST', JSON.stringify({ code: 'function Hello() { return <b>hello</b> }\nexport default Hello' }))
    const compiled = responseDouble()
    await compileRoute.handler(compileRequest, compiled.response)
    assert.equal(compiled.recorded.status, 200)
    const { url } = JSON.parse(compiled.recorded.body) as { url: string }
    assert.match(url, /^\/dsh-markdown-it\/module\/.+\.js$/u)

    const moduleRoute = routes.get('/dsh-markdown-it/module')
    assert.ok(moduleRoute)
    const moduleRequest = requestDouble('GET', '', url)
    const served = responseDouble()
    await moduleRoute.handler(moduleRequest, served.response)
    assert.equal(served.recorded.status, 200)
    assert.equal(served.recorded.headers['content-type'], 'text/javascript; charset=utf-8')
    assert.match(served.recorded.body, /__dshMarkdownIslandRuntime/u)
    assert.match(served.recorded.body, /hello/u)
  } finally {
    dispose()
  }
})

test('rejects a request without a component body', async () => {
  const routes = new Map<string, Parameters<HostWebServer['register']>[0]>()
  const webServer: HostWebServer = {
    register(route) {
      routes.set(route.path, route)
      return () => {}
    },
  }
  const dispose = registerIslandRoutes(webServer, tmpdir())
  try {
    const compileRoute = routes.get('/dsh-markdown-it/compile')
    assert.ok(compileRoute)
    const request = requestDouble('POST', JSON.stringify({ code: '   ' }))
    const response = responseDouble()
    await compileRoute.handler(request, response.response)
    assert.equal(response.recorded.status, 422)
  } finally {
    dispose()
  }
})

test('answers 404 for an unknown module', async () => {
  const routes = new Map<string, Parameters<HostWebServer['register']>[0]>()
  const webServer: HostWebServer = {
    register(route) {
      routes.set(route.path, route)
      return () => {}
    },
  }
  const dispose = registerIslandRoutes(webServer, tmpdir())
  try {
    const moduleRoute = routes.get('/dsh-markdown-it/module')
    assert.ok(moduleRoute)
    const request = requestDouble('GET', '', '/dsh-markdown-it/module/missing.js')
    const response = responseDouble()
    await moduleRoute.handler(request, response.response)
    assert.equal(response.recorded.status, 404)
  } finally {
    dispose()
  }
})
test('bundles a demo entry and returns its source', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-demo-route-'))
  const dir = join(root, 'ws', 't1s1')
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, 'index.tsx'), 'export default function Demo() { return <b>route demo</b> }')
  const routes = new Map<string, Parameters<HostWebServer['register']>[0]>()
  const webServer: HostWebServer = {
    register(route) {
      routes.set(route.path, route)
      return () => {}
    },
  }
  const dispose = registerIslandRoutes(webServer, root)
  try {
    const demoRoute = routes.get('/dsh-markdown-it/demo')
    assert.ok(demoRoute)
    const request = requestDouble('POST', JSON.stringify({ path: 'index.tsx', turn: 1, step: 1 }))
    const response = responseDouble()
    await demoRoute.handler(request, response.response)
    assert.equal(response.recorded.status, 200)
    const value = JSON.parse(response.recorded.body) as { url: string; source: string }
    assert.match(value.url, /^\/dsh-markdown-it\/module\//u)
    assert.match(value.source, /route demo/u)
  } finally {
    dispose()
  }
})
test('opens a demo entry through the injected opener', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-demo-open-'))
  const dir = join(root, 'ws', 't1s1')
  await mkdir(dir, { recursive: true })
  const entry = join(dir, 'index.tsx')
  await writeFile(entry, 'export default function Demo() { return <b>open me</b> }')
  const opened: string[] = []
  const routes = new Map<string, Parameters<HostWebServer['register']>[0]>()
  const webServer: HostWebServer = {
    register(route) {
      routes.set(route.path, route)
      return () => {}
    },
  }
  const dispose = registerIslandRoutes(webServer, root, { openPath: async path => { opened.push(path) } })
  try {
    const openRoute = routes.get('/dsh-markdown-it/open')
    assert.ok(openRoute)
    const request = requestDouble('POST', JSON.stringify({ entry }))
    const response = responseDouble()
    await openRoute.handler(request, response.response)
    assert.equal(response.recorded.status, 200)
    assert.deepEqual(opened, [entry])
  } finally {
    dispose()
  }
})

test('refuses to open a path outside the demo root', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-demo-open-'))
  const opened: string[] = []
  const routes = new Map<string, Parameters<HostWebServer['register']>[0]>()
  const webServer: HostWebServer = {
    register(route) {
      routes.set(route.path, route)
      return () => {}
    },
  }
  const dispose = registerIslandRoutes(webServer, root, { openPath: async path => { opened.push(path) } })
  try {
    const openRoute = routes.get('/dsh-markdown-it/open')
    assert.ok(openRoute)
    const request = requestDouble('POST', JSON.stringify({ entry: join(tmpdir(), 'outside.tsx') }))
    const response = responseDouble()
    await openRoute.handler(request, response.response)
    assert.equal(response.recorded.status, 403)
    assert.deepEqual(opened, [])
  } finally {
    dispose()
  }
})
test('reports an opener failure', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-demo-open-'))
  const dir = join(root, 'ws', 't1s1')
  await mkdir(dir, { recursive: true })
  const entry = join(dir, 'index.tsx')
  await writeFile(entry, 'export default function Demo() { return <b>x</b> }')
  const routes = new Map<string, Parameters<HostWebServer['register']>[0]>()
  const webServer: HostWebServer = {
    register(route) {
      routes.set(route.path, route)
      return () => {}
    },
  }
  const dispose = registerIslandRoutes(webServer, root, { openPath: async () => { throw new Error('no handler') } })
  try {
    const openRoute = routes.get('/dsh-markdown-it/open')
    assert.ok(openRoute)
    const request = requestDouble('POST', JSON.stringify({ entry }))
    const response = responseDouble()
    await openRoute.handler(request, response.response)
    assert.equal(response.recorded.status, 500)
    assert.match(response.recorded.body, /no handler/u)
  } finally {
    dispose()
  }
})
test('serves the mermaid module', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-mermaid-'))
  const script = join(root, 'mermaid.js')
  await writeFile(script, 'export default { initialize() {}, render() { return Promise.resolve({ svg: "" }) } }')
  const routes = new Map<string, Parameters<HostWebServer['register']>[0]>()
  const webServer: HostWebServer = {
    register(route) {
      routes.set(route.path, route)
      return () => {}
    },
  }
  const dispose = registerIslandRoutes(webServer, root, { mermaidScript: script })
  try {
    const route = routes.get('/dsh-markdown-it/mermaid.js')
    assert.ok(route)
    const request = requestDouble('GET', '', '/dsh-markdown-it/mermaid.js')
    const response = responseDouble()
    await route.handler(request, response.response)
    assert.equal(response.recorded.status, 200)
    assert.equal(response.recorded.headers['content-type'], 'text/javascript; charset=utf-8')
    assert.match(response.recorded.body, /initialize/u)
  } finally {
    dispose()
  }
})
test('serves katex fonts', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-katex-'))
  const fonts = join(root, 'fonts')
  await mkdir(fonts, { recursive: true })
  await writeFile(join(fonts, 'KaTeX_Main-Regular.woff2'), 'wOF2test')
  const routes = new Map<string, Parameters<HostWebServer['register']>[0]>()
  const webServer: HostWebServer = {
    register(route) {
      routes.set(route.path, route)
      return () => {}
    },
  }
  const dispose = registerIslandRoutes(webServer, root, { katexFonts: fonts })
  try {
    const route = routes.get('/dsh-markdown-it/katex/fonts')
    assert.ok(route)
    const request = requestDouble('GET', '', '/dsh-markdown-it/katex/fonts/KaTeX_Main-Regular.woff2')
    const response = responseDouble()
    await route.handler(request, response.response)
    assert.equal(response.recorded.status, 200)
    assert.equal(response.recorded.headers['content-type'], 'font/woff2')
    assert.equal(response.recorded.body, 'wOF2test')

    const traversal = requestDouble('GET', '', '/dsh-markdown-it/katex/fonts/..%2Fsecret.woff2')
    const refused = responseDouble()
    await route.handler(traversal, refused.response)
    assert.equal(refused.recorded.status, 404)
  } finally {
    dispose()
  }
})
test('serves the markmap module', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-markmap-'))
  const script = join(root, 'markmap.js')
  await writeFile(script, 'export function renderMarkmap() {}')
  const routes = new Map<string, Parameters<HostWebServer['register']>[0]>()
  const webServer: HostWebServer = {
    register(route) {
      routes.set(route.path, route)
      return () => {}
    },
  }
  const dispose = registerIslandRoutes(webServer, root, { markmapScript: script })
  try {
    const route = routes.get('/dsh-markdown-it/markmap.js')
    assert.ok(route)
    const request = requestDouble('GET', '', '/dsh-markdown-it/markmap.js')
    const response = responseDouble()
    await route.handler(request, response.response)
    assert.equal(response.recorded.status, 200)
    assert.equal(response.recorded.headers['content-type'], 'text/javascript; charset=utf-8')
    assert.match(response.recorded.body, /renderMarkmap/u)
  } finally {
    dispose()
  }
})
