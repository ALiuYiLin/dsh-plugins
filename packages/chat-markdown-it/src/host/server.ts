/**
 * Host routes that compile one author component and serve the result to the
 * page.
 *
 * `POST /dsh-markdown-it/compile` takes `{ code }` and answers `{ url }`; the
 * URL serves the compiled ES module. Modules live in process memory only, so a
 * page refresh recompiles from its own message content.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { compileComponent } from './compile.ts'

/** The subset of the Host WebServer service these routes use. */
export interface HostWebServer {
  register(route: {
    path: string
    kind: 'exact' | 'prefix'
    auth?: 'required' | 'anonymous' | 'deny'
    handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>
  }): () => void
}

/** One compiled module retained for the page. */
interface CompiledModule {
  readonly code: string
  readonly expires: number
}

/** Largest author component accepted by the compile route. */
const MAX_SOURCE_BYTES = 256 * 1024
/** How long a compiled module stays available to the page. */
const MODULE_TTL_MS = 10 * 60 * 1000

const COMPILE_PATH = '/dsh-markdown-it/compile'
const MODULE_PREFIX = '/dsh-markdown-it/module'

/**
 * Read a request body up to the source limit.
 * @param req - the incoming request.
 * @returns the request body text.
 * @throws when the body exceeds the limit.
 */
async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : chunk
    size += buffer.length
    if (size > MAX_SOURCE_BYTES) throw new Error('source too large')
    chunks.push(buffer)
  }
  return Buffer.concat(chunks).toString('utf8')
}

/**
 * Answer one JSON response.
 * @param res - the response to write.
 * @param status - HTTP status code.
 * @param value - JSON-serializable body.
 */
function sendJson(res: ServerResponse, status: number, value: unknown): void {
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(body)
}

/**
 * Register the compile and module routes.
 * @param webServer - the Host WebServer service.
 * @returns a disposer removing both routes and their retained modules.
 */
export function registerIslandRoutes(webServer: HostWebServer): () => void {
  const modules = new Map<string, CompiledModule>()
  let nextId = 0
  const disposeCompile = webServer.register({
    path: COMPILE_PATH,
    kind: 'exact',
    // The page and this route share one origin; the compiled code is local,
    // process-memory state, so no separate credential is required.
    auth: 'anonymous',
    handler: async (req, res) => {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      try {
        const raw = await readBody(req)
        const parsed: unknown = JSON.parse(raw)
        const code = (parsed as { code?: unknown } | null)?.code
        if (typeof code !== 'string' || code.trim() === '') {
          sendJson(res, 422, { error: 'code must be a non-empty string' })
          return
        }
        const compiled = compileComponent(code)
        const id = `${Date.now().toString(36)}-${(nextId += 1).toString(36)}`
        modules.set(id, { code: compiled, expires: Date.now() + MODULE_TTL_MS })
        sendJson(res, 200, { url: `${MODULE_PREFIX}/${id}.js` })
      } catch (error) {
        sendJson(res, 422, { error: error instanceof Error ? error.message : 'compile failed' })
      }
    },
  })
  const disposeModules = webServer.register({
    path: MODULE_PREFIX,
    kind: 'prefix',
    auth: 'anonymous',
    handler: (req, res) => {
      const pathname = (req.url ?? '').split('?')[0] ?? ''
      const id = pathname.slice(MODULE_PREFIX.length + 1).replace(/\.js$/u, '')
      const module = modules.get(id)
      if (module === undefined || module.expires < Date.now()) {
        modules.delete(id)
        sendJson(res, 404, { error: 'module not found' })
        return
      }
      res.writeHead(200, {
        'content-type': 'text/javascript; charset=utf-8',
        'cache-control': 'no-store',
      })
      res.end(module.code)
    },
  })
  return () => {
    disposeCompile()
    disposeModules()
    modules.clear()
  }
}
