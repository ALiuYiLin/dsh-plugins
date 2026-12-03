import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { registerIslandRoutes } from './server.ts'
import type { HostWebServer } from './server.ts'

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



