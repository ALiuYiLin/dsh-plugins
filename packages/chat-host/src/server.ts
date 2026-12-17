/**
 * Host routes that serve static demo sites, open a demo entry in the desktop,
 * and serve the browser-side optional modules (Mermaid, Markmap, the React
 * transpiler and KaTeX fonts). No source is compiled or bundled here.
 */
import { readFile, stat } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { dirname, extname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveDemoAsset, resolveDemoEntry } from './demo.ts'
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
  /** Browser-side React TSX transpiler; defaults beside the Host bundle. */
  readonly reactCompilerScript?: string
  /** KaTeX font directory served to the page; defaults beside the Host bundle. */
  readonly katexFonts?: string
}

/** Largest JSON request body accepted by the open route. */
const MAX_SOURCE_BYTES = 256 * 1024
/** Largest single static demo file served to the iframe. */
const MAX_DEMO_FILE_BYTES = 16 * 1024 * 1024

const DEMO_FILES_PREFIX = '/dsh-markdown-it/demo'
const OPEN_PATH = '/dsh-markdown-it/open'
const MERMAID_PATH = '/dsh-markdown-it/mermaid.js'
const MARKMAP_PATH = '/dsh-markdown-it/markmap.js'
const REACT_COMPILER_PATH = '/dsh-markdown-it/react-compiler.js'
const KATEX_FONTS_PREFIX = '/dsh-markdown-it/katex/fonts'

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

/** MIME type for one static demo asset. */
function contentType(file: string): string {
  switch (extname(file).toLowerCase()) {
    case '.html': case '.htm': return 'text/html; charset=utf-8'
    case '.js': case '.mjs': case '.cjs': return 'text/javascript; charset=utf-8'
    case '.css': return 'text/css; charset=utf-8'
    case '.json': case '.map': return 'application/json; charset=utf-8'
    case '.svg': return 'image/svg+xml'
    case '.png': return 'image/png'
    case '.jpg': case '.jpeg': return 'image/jpeg'
    case '.gif': return 'image/gif'
    case '.webp': return 'image/webp'
    case '.ico': return 'image/x-icon'
    case '.woff': return 'font/woff'
    case '.woff2': return 'font/woff2'
    case '.ttf': return 'font/ttf'
    case '.wasm': return 'application/wasm'
    case '.txt': return 'text/plain; charset=utf-8'
    default: return 'application/octet-stream'
  }
}

/**
 * Register the static demo, open, Mermaid/Markmap/compiler, and KaTeX routes.
 * @param webServer - the Host WebServer service.
 * @param demoRoot - directory holding demo workspaces and demo directories.
 * @param options - route hooks, such as a test opener.
 * @returns a disposer removing the routes.
 */
export function registerIslandRoutes(
  webServer: HostWebServer,
  demoRoot: string,
  options: HostRouteOptions = {},
): () => void {
  const mermaidScript = options.mermaidScript ?? join(dirname(fileURLToPath(import.meta.url)), 'mermaid.js')
  const markmapScript = options.markmapScript ?? join(dirname(fileURLToPath(import.meta.url)), 'markmap.js')
  const reactCompilerScript = options.reactCompilerScript ?? join(dirname(fileURLToPath(import.meta.url)), 'react-compiler.js')
  const katexFonts = options.katexFonts ?? join(dirname(fileURLToPath(import.meta.url)), 'assets', 'katex', 'fonts')
  let mermaidCode: string | undefined
  let markmapCode: string | undefined
  let reactCompilerCode: string | undefined

  const registerScript = (path: string, script: string, label: string, cached: () => string | undefined, set: (code: string) => void): (() => void) =>
    webServer.register({
      path,
      kind: 'exact',
      auth: 'anonymous',
      handler: async (req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          sendJson(res, 405, { error: 'method not allowed' })
          return
        }
        let code = cached()
        if (code === undefined) {
          try {
            code = await readFile(script, 'utf8')
            set(code)
          } catch {
            sendJson(res, 404, { error: `${label} module not found` })
            return
          }
        }
        res.writeHead(200, {
          'content-type': 'text/javascript; charset=utf-8',
          'cache-control': 'no-store',
        })
        res.end(req.method === 'HEAD' ? undefined : code)
      },
    })

  const disposeDemos = webServer.register({
    path: DEMO_FILES_PREFIX,
    kind: 'prefix',
    auth: 'anonymous',
    handler: async (req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      const pathname = (req.url ?? '').split('?')[0] ?? ''
      let rest: string
      try {
        rest = decodeURIComponent(pathname.slice(DEMO_FILES_PREFIX.length + 1))
      } catch {
        sendJson(res, 400, { error: 'invalid demo path' })
        return
      }
      const parts = rest.replace(/\\/gu, '/').split('/')
      const id = parts[0] ?? ''
      const file = parts.slice(1).join('/') || 'index.html'
      try {
        const entry = await resolveDemoAsset(demoRoot, id, file)
        const info = await stat(entry)
        if (info.size > MAX_DEMO_FILE_BYTES) {
          sendJson(res, 413, { error: 'demo asset is too large' })
          return
        }
        const data = await readFile(entry)
        res.writeHead(200, {
          'content-type': contentType(entry),
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
        })
        res.end(req.method === 'HEAD' ? undefined : data)
      } catch (error) {
        sendJson(res, 404, { error: error instanceof Error ? error.message : 'demo asset not found' })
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
        const parsed = JSON.parse(raw) as { entry?: unknown; id?: unknown } | null
        const requested = parsed?.entry
        const requestedId = parsed?.id
        let entry: string
        if (typeof requested === 'string' && requested.trim() !== '') {
          if (!isAbsolute(requested)) {
            sendJson(res, 422, { error: 'entry must be an absolute path' })
            return
          }
          entry = resolve(requested)
          const rootRelative = relative(resolve(demoRoot), entry)
          if (rootRelative.startsWith('..') || isAbsolute(rootRelative)) {
            sendJson(res, 403, { error: 'entry is outside the demo root' })
            return
          }
        } else if (typeof requestedId === 'string' && requestedId.trim() !== '') {
          entry = await resolveDemoEntry({ root: demoRoot, path: requestedId })
        } else {
          sendJson(res, 422, { error: 'entry or id must be a non-empty string' })
          return
        }
        try {
          const info = await stat(entry)
          if (!info.isFile()) {
            sendJson(res, 422, { error: 'entry is not a file' })
            return
          }
        } catch {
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

  const disposeMermaid = registerScript(MERMAID_PATH, mermaidScript, 'mermaid', () => mermaidCode, code => { mermaidCode = code })
  const disposeMarkmap = registerScript(MARKMAP_PATH, markmapScript, 'markmap', () => markmapCode, code => { markmapCode = code })
  const disposeReactCompiler = registerScript(
    REACT_COMPILER_PATH,
    reactCompilerScript,
    'react compiler',
    () => reactCompilerCode,
    code => { reactCompilerCode = code },
  )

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
      if (!/^[A-Za-z0-9_.-]+\.(?:woff2|woff|ttf)$/u.test(name)) {
        sendJson(res, 404, { error: 'font not found' })
        return
      }
      try {
        const data = await readFile(join(katexFonts, name))
        const type = name.endsWith('.woff2') ? 'font/woff2' : name.endsWith('.woff') ? 'font/woff' : 'font/ttf'
        res.writeHead(200, {
          'content-type': type,
          'cache-control': 'public, max-age=86400',
        })
        res.end(req.method === 'HEAD' ? undefined : data)
      } catch {
        sendJson(res, 404, { error: 'font not found' })
      }
    },
  })

  return () => {
    disposeDemos()
    disposeOpen()
    disposeMermaid()
    disposeMarkmap()
    disposeReactCompiler()
    disposeKatex()
  }
}
