/**
 * Host routes that compile author components and demos, serve the results to the
 * page, and hand a demo entry to the desktop's default application.
 *
 * `POST /dsh-markdown-it/compile` takes `{ code }` and answers `{ url }`;
 * `POST /dsh-markdown-it/demo` takes `{ path, turn?, step? }` and bundles a demo
 * file; `POST /dsh-markdown-it/open` opens a demo entry that is inside the demo
 * root. Modules live in process memory only, so a page refresh recompiles from
 * its own message content.
 */
import { readFile, stat } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compileModule } from './compile.ts'
import { buildDemo, resolveDemoEntry } from './demo.ts'
import { openWithDefaultApp } from './open.ts'

/** The subset of the Host WebServer service these routes use. */
export interface HostWebServer {
  register(route: {
    path: string
    kind: 'exact' | 'prefix'
    auth?: 'required' | 'anonymous' | 'deny'
    handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>
  }): () => void
}

/** Route hooks the composition may override; tests supply the opener. */
export interface HostRouteOptions {
  /** Open one validated demo entry; defaults to the platform opener. */
  readonly openPath?: (entry: string) => Promise<void>
  /** Mermaid ES module served to the page; defaults beside the Host bundle. */
  readonly mermaidScript?: string
  /** Markmap ES module served to the page; defaults beside the Host bundle. */
  readonly markmapScript?: string
  /** KaTeX font directory served to the page; defaults beside the Host bundle. */
  readonly katexFonts?: string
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
const DEMO_PATH = '/dsh-markdown-it/demo'
const OPEN_PATH = '/dsh-markdown-it/open'
const MERMAID_PATH = '/dsh-markdown-it/mermaid.js'
const MARKMAP_PATH = '/dsh-markdown-it/markmap.js'
const KATEX_FONTS_PREFIX = '/dsh-markdown-it/katex/fonts'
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
 * Register the compile, demo, open, and module routes.
 * @param webServer - the Host WebServer service.
 * @param demoRoot - directory holding demo workspaces and demo directories.
 * @param options - route hooks, such as a test opener.
 * @returns a disposer removing the routes and their retained modules.
 */
export function registerIslandRoutes(
  webServer: HostWebServer,
  demoRoot: string,
  options: HostRouteOptions = {},
): () => void {
  const modules = new Map<string, CompiledModule>()
  const mermaidScript = options.mermaidScript ?? join(dirname(fileURLToPath(import.meta.url)), 'mermaid.js')
  const markmapScript = options.markmapScript ?? join(dirname(fileURLToPath(import.meta.url)), 'markmap.js')
  const katexFonts = options.katexFonts ?? join(dirname(fileURLToPath(import.meta.url)), 'assets', 'katex', 'fonts')
  let mermaidCode: string | undefined
  let markmapCode: string | undefined
  let nextId = 0
  const retain = (code: string): string => {
    const id = `${Date.now().toString(36)}-${(nextId += 1).toString(36)}`
    modules.set(id, { code, expires: Date.now() + MODULE_TTL_MS })
    return `${MODULE_PREFIX}/${id}.js`
  }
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
        sendJson(res, 200, { url: retain(await compileModule(code)) })
      } catch (error) {
        sendJson(res, 422, { error: error instanceof Error ? error.message : 'compile failed' })
      }
    },
  })
  const disposeDemo = webServer.register({
    path: DEMO_PATH,
    kind: 'exact',
    auth: 'anonymous',
    handler: async (req, res) => {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      try {
        const raw = await readBody(req)
        const parsed = JSON.parse(raw) as { path?: unknown; turn?: unknown; step?: unknown } | null
        const demoPath = parsed?.path
        if (typeof demoPath !== 'string' || demoPath.trim() === '') {
          sendJson(res, 422, { error: 'path must be a non-empty string' })
          return
        }
        const turn = typeof parsed?.turn === 'number' ? parsed.turn : undefined
        const step = typeof parsed?.step === 'number' ? parsed.step : undefined
        const entry = await resolveDemoEntry({ root: demoRoot, path: demoPath, turn, step })
        const built = await buildDemo(entry)
        if (!built.ok) {
          sendJson(res, 422, { error: 'demo build failed', errors: built.errors })
          return
        }
        const source = await readFile(entry, 'utf8')
        sendJson(res, 200, { url: retain(built.code), source, entry })
      } catch (error) {
        sendJson(res, 404, { error: error instanceof Error ? error.message : 'demo lookup failed' })
      }
    },
  })
  const disposeOpen = webServer.register({
    path: OPEN_PATH,
    kind: 'exact',
    auth: 'anonymous',
    handler: async (req, res) => {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      try {
        const raw = await readBody(req)
        const parsed = JSON.parse(raw) as { entry?: unknown } | null
        const requested = parsed?.entry
        if (typeof requested !== 'string' || requested.trim() === '') {
          sendJson(res, 422, { error: 'entry must be a non-empty string' })
          return
        }
        if (!isAbsolute(requested)) {
          sendJson(res, 422, { error: 'entry must be an absolute path' })
          return
        }
        const entry = resolve(requested)
        const rootRelative = relative(resolve(demoRoot), entry)
        if (rootRelative.startsWith('..') || isAbsolute(rootRelative)) {
          sendJson(res, 403, { error: 'entry is outside the demo root' })
          return
        }
        try {
          const info = await stat(entry)
          if (!info.isFile()) {
            sendJson(res, 422, { error: 'entry is not a file' })
            return
          }
        } catch {
          // The entry was removed between rendering and the click.
          sendJson(res, 404, { error: 'demo entry not found' })
          return
        }
        await (options.openPath ?? openWithDefaultApp)(entry)
        sendJson(res, 200, { ok: true })
      } catch (error) {
        sendJson(res, 500, { error: error instanceof Error ? error.message : 'open failed' })
      }
    },
  })
  const disposeMermaid = webServer.register({
    path: MERMAID_PATH,
    kind: 'exact',
    auth: 'anonymous',
    handler: async (req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      try {
        mermaidCode ??= await readFile(mermaidScript, 'utf8')
      } catch {
        sendJson(res, 404, { error: 'mermaid module not found' })
        return
      }
      res.writeHead(200, {
        'content-type': 'text/javascript; charset=utf-8',
        'cache-control': 'no-store',
      })
      res.end(req.method === 'HEAD' ? undefined : mermaidCode)
    },
  })
  const disposeMarkmap = webServer.register({
    path: MARKMAP_PATH,
    kind: 'exact',
    auth: 'anonymous',
    handler: async (req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      try {
        markmapCode ??= await readFile(markmapScript, 'utf8')
      } catch {
        sendJson(res, 404, { error: 'markmap module not found' })
        return
      }
      res.writeHead(200, {
        'content-type': 'text/javascript; charset=utf-8',
        'cache-control': 'no-store',
      })
      res.end(req.method === 'HEAD' ? undefined : markmapCode)
    },
  })
  const disposeKatex = webServer.register({
    path: KATEX_FONTS_PREFIX,
    kind: 'prefix',
    auth: 'anonymous',
    handler: async (req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      const pathname = (req.url ?? '').split('?')[0] ?? ''
      let name: string
      try {
        name = decodeURIComponent(pathname.slice(KATEX_FONTS_PREFIX.length + 1))
      } catch {
        sendJson(res, 400, { error: 'invalid font name' })
        return
      }
      // Only a flat font filename may reach the directory; no subpaths, no
      // other extensions.
      if (!/^[A-Za-z0-9_.-]+\.(?:woff2|woff|ttf)$/u.test(name)) {
        sendJson(res, 404, { error: 'font not found' })
        return
      }
      try {
        const data = await readFile(join(katexFonts, name))
        const contentType = name.endsWith('.woff2')
          ? 'font/woff2'
          : name.endsWith('.woff') ? 'font/woff' : 'font/ttf'
        res.writeHead(200, {
          'content-type': contentType,
          'cache-control': 'public, max-age=86400',
        })
        res.end(req.method === 'HEAD' ? undefined : data)
      } catch {
        // A stale stylesheet can name a font this build no longer ships.
        sendJson(res, 404, { error: 'font not found' })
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
    disposeDemo()
    disposeOpen()
    disposeMermaid()
    disposeMarkmap()
    disposeKatex()
    disposeModules()
    modules.clear()
  }
}
