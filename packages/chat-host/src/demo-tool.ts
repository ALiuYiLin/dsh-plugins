/**
 * `demo_check`: prepare or validate a static demo site.
 *
 * A demo is a folder with built output at `dist/index.html` (and any built
 * assets). This tool never compiles or bundles it. Without `path` it creates a
 * stable demo directory; with `id` and `path` it checks that the requested
 * file exists.
 */
import { isAbsolute, relative, resolve } from 'node:path'
import { stat } from 'node:fs/promises'
import { createDemoId, createRequestDir, isDemoId, workspaceName } from './demo.ts'

/** The Host tools service subset this tool registers through. */
export interface ToolsService {
  register(tool: DemoCheckTool): () => void
}

/** One parameter of the demo check tool. */
interface ParameterSchema {
  readonly type: 'string'
  readonly required?: boolean
  readonly description?: string
}

/** One validation error. */
export interface DemoCheckError {
  readonly text: string
}

/** Result the tool returns to the model. */
export interface DemoCheckValue {
  readonly ok: boolean
  readonly dir: string
  readonly id?: string
  readonly entry?: string
  readonly errors: readonly DemoCheckError[]
}

/** The tool definition this plugin registers. */
export interface DemoCheckTool {
  readonly name: string
  readonly description: string
  readonly parameters: Readonly<Record<string, ParameterSchema>>
  readonly output: {
    readonly schema: unknown
    readonly render: (args: unknown, value: DemoCheckValue) => readonly { readonly type: 'text'; readonly text: string }[]
  }
  readonly execute: (args: { path?: string; id?: string }, exec: unknown) => Promise<DemoCheckValue>
  readonly presentCall: (args: unknown) => unknown
}

/** Session facts the tool reads from its execution context. */
interface SessionFacts {
  readonly cwd?: string
}

/**
 * Read the session working directory from the execution context.
 * @param exec - tool execution context.
 * @returns whatever the context exposes.
 */
function sessionFacts(exec: unknown): SessionFacts {
  if (typeof exec !== 'object' || exec === null) return {}
  const agent = (exec as { agent?: unknown }).agent
  if (typeof agent !== 'object' || agent === null) return {}
  const session = (agent as { session?: unknown }).session
  if (typeof session !== 'object' || session === null) return {}
  const record = session as { readonly header?: { readonly cwd?: unknown } | undefined }
  return typeof record.header?.cwd === 'string' ? { cwd: record.header.cwd } : {}
}

/**
 * Test whether a path stays inside a directory.
 * @param root - resolved root.
 * @param candidate - resolved candidate.
 * @returns whether the candidate is the root or below it.
 */
function isInside(root: string, candidate: string): boolean {
  const rel = relative(root, candidate)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

/**
 * Build the demo check tool bound to one demo root.
 * @param root - demo root.
 * @returns the tool definition.
 */
export function createDemoCheckTool(root: string): DemoCheckTool {
  return {
    name: 'demo_check',
    description: 'Prepare or validate a static demo site for the conversation. Without `path`, create a demo '
      + 'directory with a stable id and return its id and path. Build any frontend stack there so it has an '
      + '`dist/index.html` entry (plus any assets), then call demo_check with that `id` and a relative `path` '
      + 'to verify the entry exists. Render the site with a `:::demo` block and the id on its own line. The plugin '
      + 'does not compile, bundle, or install dependencies for the demo.',
    parameters: {
      id: {
        type: 'string',
        description: 'Stable demo id returned by the prepare call; required when `path` is given.',
      },
      path: {
        type: 'string',
        description: 'File inside the demo directory to verify, usually `dist/index.html`. Omit to prepare the directory.',
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['ok', 'dir', 'errors'],
        properties: {
          ok: { type: 'boolean' },
          dir: { type: 'string' },
          id: { type: 'string' },
          entry: { type: 'string' },
          errors: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['text'],
              properties: { text: { type: 'string' } },
            },
          },
        },
      },
      render: (_args, value) => {
        if (!value.ok) {
          const lines = value.errors.map(error => `- ${error.text}`)
          const id = value.id === undefined ? '' : `\nDemo id: ${value.id}`
          return [{ type: 'text', text: `Demo check failed.${id}\nDirectory: ${value.dir}\n${lines.join('\n')}` }]
        }
        const demoRef = value.id
        if (value.entry === undefined) {
          return [{
            type: 'text',
            text: `Demo directory: ${value.dir}\nDemo id: ${value.id ?? '(unknown)'}\n`
              + 'Build your site there with your own toolchain so the folder contains dist/index.html (plus any assets it references). '
              + 'Use your own toolchain if needed; the plugin serves the built folder as-is and does not bundle it.\n'
              + `Render with:\n:::demo\n${demoRef ?? '<id>'}\n:::`,
          }]
        }
        return [{
          type: 'text',
          text: `Demo ready.\nDemo id: ${value.id ?? '(unknown)'}\nEntry: ${value.entry}\n`
            + `Render with:\n:::demo\n${demoRef ?? value.id ?? '<id>'}\n:::`,
        }]
      },
    },
    async execute(args, exec) {
      const requested = args.path?.trim() ?? ''
      const idArg = args.id?.trim() ?? ''
      const facts = sessionFacts(exec)
      const workspace = workspaceName(facts.cwd)
      const rootPath = resolve(root)

      if (idArg !== '') {
        if (!isDemoId(idArg)) {
          return { ok: false, dir: rootPath, id: idArg, errors: [{ text: `invalid demo id: ${idArg}` }] }
        }
        const dir = await createRequestDir(root, workspace, idArg)
        if (requested === '') return { ok: true, dir, id: idArg, errors: [] }
        const entry = resolve(dir, requested)
        if (!isInside(dir, entry)) {
          return { ok: false, dir, id: idArg, entry, errors: [{ text: `demo file escapes the demo directory: ${requested}` }] }
        }
        try {
          const info = await stat(entry)
          if (!info.isFile()) throw new Error('not a file')
        } catch {
          return { ok: false, dir, id: idArg, entry, errors: [{ text: `demo file not found: ${requested}. Build the site first so dist/index.html exists.` }] }
        }
        return { ok: true, dir, id: idArg, entry, errors: [] }
      }

      if (requested !== '') {
        return { ok: false, dir: rootPath, errors: [{ text: 'demo_check requires an id when path is provided' }] }
      }

      const id = createDemoId()
      const dir = await createRequestDir(root, workspace, id)
      return { ok: true, dir, id, errors: [] }
    },
    presentCall: args => ({ card: 'generic', title: 'Check demo site', kind: 'other', rawInput: args }),
  }
}
