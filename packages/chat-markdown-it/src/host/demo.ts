/**
 * Demo components: one author-written file per request, bundled in the Host and
 * mounted in the page.
 *
 * A demo lives under `<demoRoot>/<workspace>/<request>/`, with npm dependencies
 * installed once per workspace from `<demoRoot>/<workspace>/package.json`. The
 * Host bundles the entry with esbuild, so relative imports, package imports,
 * CSS, and local images all resolve at build time; the page only imports the
 * finished ES module.
 */
import { randomBytes } from 'node:crypto'
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from 'node:path'
import { build } from 'esbuild'
import type { Plugin } from 'esbuild'

/** Demo root inside the plugin directory. */
export const DEMO_DIRECTORY = 'demo'
/** Largest demo bundle the compile route accepts. */
export const MAX_DEMO_BYTES = 3 * 1024 * 1024
/** Stable demo directory ids, e.g. `d-1a2b3c4d`. */
const DEMO_ID = /^d-[a-z0-9]{4,}$/i
/** Entry extensions a demo may use. */
const ENTRY_EXTENSIONS = new Set(['.tsx', '.ts', '.jsx', '.js'])
/** Image extensions inlined as data URLs. */
const INLINE_ASSET_LOADERS = {
  '.png': 'dataurl', '.jpg': 'dataurl', '.jpeg': 'dataurl',
  '.gif': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl',
} as const
const RUNTIME_NAMESPACE = 'dsh-demo-runtime'
const CSS_NAMESPACE = 'dsh-demo-css'
/** React names a demo may import from `react`. */
const REACT_NAMES = [
  'useState', 'useEffect', 'useLayoutEffect', 'useMemo', 'useRef', 'useCallback',
  'useReducer', 'useContext', 'useId', 'useSyncExternalStore', 'useTransition',
  'Fragment', 'createElement', 'createContext', 'forwardRef', 'memo', 'lazy',
]
/** Binds the named React exports to the page runtime's React. */
const REACT_SHIM = [
  'const R = window.__dshMarkdownIslandRuntime.React',
  'export default R',
  `export const { ${REACT_NAMES.join(', ')} } = R`,
].join('\n')
/** Binds the automatic JSX runtime to the page runtime. */
const JSX_RUNTIME_SHIM = [
  'const R = window.__dshMarkdownIslandRuntime.jsxRuntime',
  'export const jsx = R.jsx',
  'export const jsxs = R.jsxs',
  'export const Fragment = R.Fragment',
].join('\n')

/** One diagnostic from an esbuild failure. */
export interface DemoDiagnostic {
  readonly text: string
  readonly file?: string
  readonly line?: number
  readonly column?: number
}

/** Outcome of bundling one demo entry. */
export type DemoBuild =
  | { readonly ok: true; readonly code: string }
  | { readonly ok: false; readonly errors: readonly DemoDiagnostic[] }

/** Options for one demo lookup. */
export interface DemoLookup {
  /** Demo root. */
  readonly root: string
  /** Absolute path, or a path relative to `<root>/<workspace>/<request>/`. */
  readonly path: string
  /** Request turn, used to resolve a relative path. */
  readonly turn?: number | undefined
  /** Request step, used to resolve a relative path. */
  readonly step?: number | undefined
}

/**
 * Build a request directory name from its turn and step.
 * @param turn - model turn number.
 * @param step - model step number.
 * @returns the request directory name.
 */
export function requestId(turn: number, step: number): string {
  return `t${Math.trunc(turn)}s${Math.trunc(step)}`
}

/**
 * Create one stable demo directory id.
 * @returns a short random id that stays valid across turns and steps.
 */
export function createDemoId(): string {
  return `d-${randomBytes(4).toString('hex')}`
}

/**
 * Test whether a path segment is a stable demo id.
 * @param value - candidate segment.
 * @returns whether it matches the generated id shape.
 */
export function isDemoId(value: string): boolean {
  return DEMO_ID.test(value)
}

/**
 * Find a demo entry by its stable id across workspace directories.
 * @param root - demo root.
 * @param id - stable demo id.
 * @param entry - path inside the demo directory.
 * @returns the absolute entry path.
 * @throws when the entry is missing, escapes its directory, or is ambiguous.
 */
async function findDemoById(root: string, id: string, entry: string): Promise<string> {
  const workspaces = await readdir(root, { withFileTypes: true })
  const matches: string[] = []
  for (const workspace of workspaces) {
    if (!workspace.isDirectory()) continue
    const directory = join(root, workspace.name, id)
    const candidate = resolve(directory, entry)
    if (!isInside(directory, candidate)) continue
    try {
      const info = await stat(candidate)
      if (info.isFile()) matches.push(candidate)
    } catch {
      // This workspace has no such demo.
    }
  }
  if (matches.length === 1) return matches[0] as string
  if (matches.length === 0) throw new Error(`demo not found: ${id}`)
  throw new Error(`demo id is ambiguous across workspaces: ${id}`)
}

/**
 * Sanitize a workspace name for use as a directory.
 * @param cwd - session working directory, when known.
 * @returns a safe single path segment.
 */
export function workspaceName(cwd: string | undefined): string {
  if (cwd === undefined) return 'workspace'
  const name = basename(cwd).replace(/[^A-Za-z0-9._-]/gu, '-')
  return name === '' ? 'workspace' : name
}

/**
 * Ensure the per-workspace demo directory and its package manifest exist.
 * @param root - demo root.
 * @param workspace - workspace directory name.
 * @returns the workspace directory.
 */
export async function ensureWorkspace(root: string, workspace: string): Promise<string> {
  const directory = join(root, workspace)
  await mkdir(directory, { recursive: true })
  const manifest = join(directory, 'package.json')
  try {
    await stat(manifest)
  } catch {
    // No manifest yet: seed one so demos can add npm dependencies.
    await writeFile(manifest, `${JSON.stringify({ private: true, dependencies: {} }, null, 2)}\n`, 'utf8')
  }
  return directory
}

/**
 * Create one request directory.
 * @param root - demo root.
 * @param workspace - workspace directory name.
 * @param request - request directory name.
 * @returns the request directory.
 */
export async function createRequestDir(root: string, workspace: string, request: string): Promise<string> {
  const directory = join(await ensureWorkspace(root, workspace), request)
  await mkdir(directory, { recursive: true })
  return directory
}

/**
 * Test whether a path stays inside a root.
 * @param root - resolved root directory.
 * @param candidate - resolved candidate path.
 * @returns whether the candidate is the root or below it.
 */
function isInside(root: string, candidate: string): boolean {
  const rel = relative(root, candidate)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

/**
 * Find a relative demo path across workspace request directories.
 * @param root - demo root.
 * @param path - path relative to the request directory.
 * @param turn - request turn.
 * @param step - request step.
 * @returns the resolved entry path.
 * @throws when the path is missing or ambiguous across workspaces.
 */
async function findRelative(root: string, path: string, turn: number | undefined, step: number | undefined): Promise<string> {
  if (turn === undefined || step === undefined) {
    throw new Error('relative demo paths require the request turn and step')
  }
  const request = requestId(turn, step)
  const matches: string[] = []
  const entries = await readdir(root, { withFileTypes: true })
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const candidate = join(root, entry.name, request, path)
    try {
      const info = await stat(candidate)
      if (info.isFile()) matches.push(candidate)
    } catch {
      // The request directory or file does not exist in this workspace.
    }
  }
  if (matches.length === 1) return matches[0] as string
  if (matches.length === 0) throw new Error(`demo not found: ${path}`)
  throw new Error(`demo path is ambiguous across workspaces: ${path}`)
}

/**
 * Resolve one demo entry.
 * @param lookup - root, path, and the request identity for relative paths.
 * @returns the absolute entry path.
 * @throws when the path is empty, outside the root, missing, or not an entry.
 */
export async function resolveDemoEntry(lookup: DemoLookup): Promise<string> {
  const root = resolve(lookup.root)
  const requested = lookup.path.trim()
  if (requested === '') throw new Error('demo path is empty')
  let entry: string
  if (isAbsolute(requested)) {
    entry = resolve(requested)
  } else {
    const parts = requested.replace(/\\/gu, '/').split('/')
    const head = parts[0] ?? ''
    if (isDemoId(head)) {
      entry = await findDemoById(root, head, parts.slice(1).join('/') || 'index.tsx')
    } else {
      entry = await findRelative(root, requested, lookup.turn, lookup.step)
    }
  }
  if (!isInside(root, entry)) throw new Error(`demo path escapes the demo root: ${requested}`)
  const extension = entry.slice(entry.lastIndexOf('.')).toLowerCase()
  if (!ENTRY_EXTENSIONS.has(extension)) throw new Error(`demo entry must be .tsx, .ts, .jsx, or .js: ${requested}`)
  try {
    const info = await stat(entry)
    if (!info.isFile()) throw new Error(`demo entry is not a file: ${requested}`)
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('demo entry is not a file')) throw error
    throw new Error(`demo not found: ${requested}`)
  }
  return entry
}

/** A virtual module the demo bundler resolves instead of page-provided libraries. */
function reactRuntimePlugin(): Plugin {
  return {
    name: 'dsh-demo-react-runtime',
    setup(context) {
      context.onResolve({ filter: /^react$/ }, () => ({ path: 'react', namespace: RUNTIME_NAMESPACE }))
      context.onResolve({ filter: /^react\/jsx-(dev-)?runtime$/ }, () => ({ path: 'jsx-runtime', namespace: RUNTIME_NAMESPACE }))
      context.onResolve({ filter: /^react-dom(\/.*)?$/ }, args => ({
        errors: [{ text: `${args.path} is not available in a demo; the page owns the React root` }],
      }))
      context.onLoad({ filter: /.*/, namespace: RUNTIME_NAMESPACE }, args => ({
        loader: 'js',
        contents: args.path === 'jsx-runtime' ? JSX_RUNTIME_SHIM : REACT_SHIM,
      }))
    },
  }
}

/**
 * Keep demo imports inside the request directory and inject CSS imports as
 * style elements.
 * @param root - the request directory.
 * @returns the plugin.
 */
function demoAssetsPlugin(root: string): Plugin {
  return {
    name: 'dsh-demo-assets',
    setup(context) {
      context.onResolve({ filter: /\.css$/ }, args => {
        const target = isAbsolute(args.path) ? args.path : resolve(args.resolveDir, args.path)
        if (!isInside(root, target)) {
          return { errors: [{ text: `demo CSS must stay inside the demo directory: ${args.path}` }] }
        }
        return { path: target, namespace: CSS_NAMESPACE }
      })
      context.onLoad({ filter: /.*/, namespace: CSS_NAMESPACE }, async args => {
        const css = await readFile(args.path, 'utf8')
        return {
          loader: 'js',
          contents: `const css = ${JSON.stringify(css)}\n`
            + 'const style = document.createElement("style")\n'
            + 'style.setAttribute("data-dsh-demo-css", "")\n'
            + 'style.textContent = css\n'
            + 'document.head.appendChild(style)\n'
            + 'export default css\n',
        }
      })
      context.onResolve({ filter: /^(?:\.{1,2}[\\/]|[\\/]|[A-Za-z]:[\\/])/ }, args => {
        // Package-internal relative imports resolve through esbuild's own rules.
        if (!isInside(root, args.importer)) return undefined
        const target = resolve(args.resolveDir, args.path)
        if (!isInside(root, target)) {
          return { errors: [{ text: `demo imports must stay inside the demo directory: ${args.path}` }] }
        }
        // Extensionless imports fall through so esbuild probes `.tsx`, `.ts`,
        // `.jsx`, `.js`, and directory indexes; an explicit path is final.
        return extname(target) === '' ? undefined : { path: target }
      })
    },
  }
}

/**
 * Read esbuild diagnostics from a thrown build error.
 * @param error - the thrown value.
 * @returns diagnostics, or undefined when this is not a build failure.
 */
function esbuildDiagnostics(error: unknown): readonly DemoDiagnostic[] | undefined {
  if (typeof error !== 'object' || error === null || !('errors' in error)) return undefined
  const errors = (error as { errors?: unknown }).errors
  if (!Array.isArray(errors)) return undefined
  return errors.map(item => {
    const message = item as { text?: unknown; location?: { file?: unknown; line?: unknown; column?: unknown } | null }
    const location = message.location ?? undefined
    return {
      text: typeof message.text === 'string' ? message.text : 'demo build failed',
      ...(typeof location?.file === 'string' ? { file: location.file } : {}),
      ...(typeof location?.line === 'number' ? { line: location.line } : {}),
      ...(typeof location?.column === 'number' ? { column: location.column } : {}),
    }
  })
}

/**
 * Bundle one demo entry into a browser ES module.
 * @param entry - absolute entry path.
 * @returns the bundled module, or its diagnostics.
 */
export async function buildDemo(entry: string): Promise<DemoBuild> {
  const root = dirname(resolve(entry))
  try {
    const result = await build({
      entryPoints: [resolve(entry)],
      absWorkingDir: root,
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'browser',
      target: 'es2022',
      jsx: 'automatic',
      logLevel: 'silent',
      define: { 'process.env.NODE_ENV': '"production"' },
      loader: { ...INLINE_ASSET_LOADERS },
      plugins: [reactRuntimePlugin(), demoAssetsPlugin(root)],
    })
    const code = result.outputFiles[0]?.text
    if (code === undefined) return { ok: false, errors: [{ text: 'esbuild produced no output' }] }
    if (Buffer.byteLength(code) > MAX_DEMO_BYTES) {
      return { ok: false, errors: [{ text: `demo bundle exceeds ${MAX_DEMO_BYTES} bytes` }] }
    }
    return { ok: true, code }
  } catch (error) {
    const diagnostics = esbuildDiagnostics(error)
    if (diagnostics !== undefined) return { ok: false, errors: diagnostics }
    throw error
  }
}


