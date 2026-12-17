/**
 * Host routes that serve static demo sites and the browser-side optional
 * modules (Mermaid, Markmap, the React transpiler and KaTeX fonts). No source
 * is compiled or bundled here. Demo previews open in DSH's own right-sidebar
 * Browser tab via the Client service, not through a Host platform opener.
 */
import { readFile, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { dirname, extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEMO_ENTRY, resolveDemoAsset } from './demo.ts'

/** The subset of the Host WebServer service these routes use. */
export interface HostWebServer {
  register(route: {
    path: string
    kind: 'exact' | 'prefix'
    auth?: 'required' | 'anonymous' | 'deny'
    handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>
  }): () => void
}

/** Route hooks the composition may override; tests supply temporary assets. */
export interface HostRouteOptions {
  /** Mermaid ES module served to the page; defaults beside the Host bundle. */
  readonly mermaidScript?: string
  /** Markmap ES module served to the page; defaults beside the Host bundle. */
  readonly markmapScript?: string
  /** Browser-side React TSX transpiler; defaults beside the Host bundle. */
  readonly reactCompilerScript?: string
  /** KaTeX font directory served to the page; defaults beside the Host bundle. */
  readonly katexFonts?: string
}

/** Largest single static demo file served to the iframe. */
const MAX_DEMO_FILE_BYTES = 16 * 1024 * 1024

const DEMO_FILES_PREFIX = '/dsh-markdown-it/demo'
/** Same-origin Host endpoint advertising the loopback demo server used by DSH's Browser tab. */
export const DEMO_BROWSER_ORIGIN_PATH = '/dsh-markdown-it/demo-origin'
const MERMAID_PATH = '/dsh-markdown-it/mermaid.js'
const MARKMAP_PATH = '/dsh-markdown-it/markmap.js'
const REACT_COMPILER_PATH = '/dsh-markdown-it/react-compiler.js'
const KATEX_FONTS_PREFIX = '/dsh-markdown-it/katex/fonts'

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
 * Serve one demo file. Shared by the DSH web route and the dedicated loopback
 * server that DSH's right-Sidebar Browser tab navigates to.
 * @param demoRoot - demo root directory.
 * @param req - incoming request.
 * @param res - response to write.
 */
async function serveDemoFile(demoRoot: string, req: IncomingMessage, res: ServerResponse): Promise<void> {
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
  const file = parts.slice(1).join('/') || DEMO_ENTRY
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
}

/**
 * Register the static demo, Mermaid/Markmap/compiler, and KaTeX routes.
 * @param webServer - the Host WebServer service.
 * @param demoRoot - directory holding demo workspaces and demo directories.
 * @param options - asset hooks, such as test fixture scripts and fonts.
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
    handler: (req, res) => serveDemoFile(demoRoot, req, res),
  })

  // DSH's Browser tab is a separate webview/document. Navigating it from the
  // desktop app's dsh-app:// origin to the DSH HTTP port carries a cross-site
  // Fetch-Metadata marker, which the Host's API origin fence correctly rejects
  // for every route, including anonymous ones. Serve static demo files on a
  // tiny loopback-only HTTP origin instead; it has no DSH API and only exposes
  // the same read-only demo files. The Client discovers its ephemeral origin
  // through a same-origin descriptor route.
  const demoBrowserServer = createServer((req, res) => {
    void serveDemoFile(demoRoot, req, res).catch(error => {
      if (!res.headersSent) {
        sendJson(res, 500, { error: error instanceof Error ? error.message : 'demo server error' })
      } else {
        res.destroy()
      }
    })
  })
  const demoBrowserOrigin = new Promise<string>((resolveOrigin, rejectOrigin) => {
    demoBrowserServer.once('error', rejectOrigin)
    demoBrowserServer.listen(0, '127.0.0.1', () => {
      const address = demoBrowserServer.address()
      if (typeof address === 'object' && address !== null) resolveOrigin(`http://127.0.0.1:${address.port}`)
      else rejectOrigin(new Error('demo browser server has no address'))
    })
  })
  // The descriptor may never be requested; keep a bind failure handled.
  void demoBrowserOrigin.catch(() => {})
  const disposeDemoOrigin = webServer.register({
    path: DEMO_BROWSER_ORIGIN_PATH,
    kind: 'exact',
    auth: 'anonymous',
    handler: async (req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { error: 'method not allowed' })
        return
      }
      try {
        const origin = await demoBrowserOrigin
        if (req.method === 'HEAD') {
          res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
          res.end()
          return
        }
        sendJson(res, 200, { origin })
      } catch (error) {
        sendJson(res, 503, { error: error instanceof Error ? error.message : 'demo browser server unavailable' })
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
    disposeDemoOrigin()
    disposeMermaid()
    disposeMarkmap()
    disposeReactCompiler()
    disposeKatex()
    void demoBrowserOrigin.then(() => { demoBrowserServer.close() }, () => {})
  }
}
