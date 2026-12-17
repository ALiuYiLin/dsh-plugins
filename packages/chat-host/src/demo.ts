/**
 * Demo sites: a self-contained static folder whose build output is
 * `dist/index.html`.
 *
 * A demo lives under `<demoRoot>/<workspace>/<demo id>/`. The plugin does not
 * care how that folder was built; it only serves it in a sandboxed iframe.
 * Host-side code does no bundling or TSX compilation for demos.
 */
import { randomBytes } from 'node:crypto'
import { mkdir, readdir, stat } from 'node:fs/promises'
import { basename, extname, isAbsolute, join, relative, resolve } from 'node:path'

/** Demo root inside the profile directory. */
export const DEMO_DIRECTORY = 'demo'
/** Entry file every built demo site must provide. */
export const DEMO_ENTRY = 'dist/index.html'
/** Stable demo directory ids, e.g. `d-1a2b3c4d`. */
const DEMO_ID = /^d-[a-z0-9]{4,}$/i

/** Options for one demo lookup. */
export interface DemoLookup {
  /** Demo root. */
  readonly root: string
  /** Stable demo id, `<id>/<relative>`, or an absolute path under the demo root. */
  readonly path: string
  /** Legacy request turn (ignored; kept for callers that still pass it). */
  readonly turn?: number | undefined
  /** Legacy request step (ignored; kept for callers that still pass it). */
  readonly step?: number | undefined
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
 * Create one stable demo directory.
 * @param root - demo root.
 * @param workspace - workspace directory name.
 * @param id - stable demo id.
 * @returns the demo directory.
 */
export async function createRequestDir(root: string, workspace: string, id: string): Promise<string> {
  const directory = join(root, workspace, id)
  await mkdir(directory, { recursive: true })
  return directory
}

/**
 * Test whether a path stays inside a root.
 * @param root - resolved root.
 * @param candidate - resolved candidate.
 * @returns whether the candidate is the root or below it.
 */
function isInside(root: string, candidate: string): boolean {
  const rel = relative(root, candidate)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

/**
 * Find one file inside a demo directory by stable id across workspaces.
 * @param root - demo root.
 * @param id - stable demo id.
 * @param entry - path inside the demo directory.
 * @returns the absolute file path.
 * @throws when the file is missing, escapes its directory, or is ambiguous.
 */
async function findDemoFile(root: string, id: string, entry: string): Promise<string> {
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
      // This workspace has no such demo file.
    }
  }
  if (matches.length === 1) return matches[0] as string
  if (matches.length === 0) throw new Error(`demo not found: ${id}`)
  throw new Error(`demo id is ambiguous across workspaces: ${id}`)
}

/**
 * Resolve one demo entry (`dist/index.html` by default).
 * @param lookup - demo root, id/path and optional legacy request identity.
 * @returns the absolute entry path.
 * @throws when the path is empty, outside the root, missing, or not HTML.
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
    if (!isDemoId(head)) throw new Error(`demo id is invalid: ${requested}`)
    entry = await findDemoFile(root, head, parts.slice(1).join('/') || DEMO_ENTRY)
  }
  if (!isInside(root, entry)) throw new Error(`demo path escapes the demo root: ${requested}`)
  if (extname(entry).toLowerCase() !== '.html') {
    throw new Error(`demo entry must be an HTML file at dist/index.html: ${requested}`)
  }
  try {
    const info = await stat(entry)
    if (!info.isFile()) throw new Error(`demo entry is not a file: ${requested}`)
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('demo entry is not a file')) throw error
    throw new Error(`demo not found: ${requested}`)
  }
  return entry
}

/**
 * Resolve one static asset inside a demo folder.
 * @param root - demo root.
 * @param id - stable demo id.
 * @param file - path relative to the demo directory; empty means dist/index.html.
 * @returns the absolute file path.
 * @throws when the file is missing, escapes its directory, or is ambiguous.
 */
export async function resolveDemoAsset(root: string, id: string, file: string): Promise<string> {
  if (!isDemoId(id)) throw new Error(`demo id is invalid: ${id}`)
  return await findDemoFile(resolve(root), id, file || DEMO_ENTRY)
}
