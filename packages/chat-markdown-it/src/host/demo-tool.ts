/**
 * `demo_check`: the model-facing compile check for demo components.
 *
 * The tool creates the request directory, accepts an optional entry path, and
 * returns the directory plus esbuild diagnostics. The model writes files under
 * the returned directory, retries the check until it passes, then renders the
 * entry with `:::demo <path>`.
 */
import { dirname, isAbsolute, relative, resolve } from 'node:path'
import { buildDemo, createRequestDir, requestId, workspaceName } from './demo.ts'
import type { DemoDiagnostic } from './demo.ts'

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

/** Result the tool returns to the model. */
export interface DemoCheckValue {
  readonly ok: boolean
  readonly dir: string
  readonly entry?: string
  readonly errors: readonly DemoDiagnostic[]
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
  readonly execute: (args: { path?: string }, exec: unknown) => Promise<DemoCheckValue>
  readonly presentCall: (args: unknown) => unknown
}

/** Session facts the tool reads from its execution context. */
interface SessionFacts {
  readonly cwd?: string
  readonly turn?: number
  readonly step?: number
}

/**
 * Read the session working directory and the current step from the execution
 * context. The step is the last `step/start` event, which is the step the
 * eventual assistant message carries.
 * @param exec - tool execution context.
 * @returns whatever the context exposes.
 */
function sessionFacts(exec: unknown): SessionFacts {
  if (typeof exec !== 'object' || exec === null) return {}
  const agent = (exec as { agent?: unknown }).agent
  if (typeof agent !== 'object' || agent === null) return {}
  const session = (agent as { session?: unknown }).session
  if (typeof session !== 'object' || session === null) return {}
  const record = session as {
    readonly header?: { readonly cwd?: unknown } | undefined
    readonly snapshotEvents?: () => readonly { readonly type?: unknown; readonly data?: unknown }[]
  }
  const cwd = typeof record.header?.cwd === 'string' ? record.header.cwd : undefined
  let turn: number | undefined
  let step: number | undefined
  const events = record.snapshotEvents?.() ?? []
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    if (event?.type !== 'step/start') continue
    const data = event.data as { readonly turn?: unknown; readonly step?: unknown } | undefined
    if (typeof data?.turn === 'number' && typeof data.step === 'number') {
      turn = data.turn
      step = data.step
    }
    break
  }
  return { ...(cwd === undefined ? {} : { cwd }), ...(turn === undefined ? {} : { turn }), ...(step === undefined ? {} : { step }) }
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
    description: 'Prepare or compile a demo component for the conversation. Without `path`, create the '
      + 'per-request demo directory and return it plus the workspace package.json location. With `path`, '
      + 'compile that entry (absolute under the demo root, or relative to the request directory) and return '
      + 'esbuild diagnostics. Write demo files under the returned directory, add npm dependencies in the '
      + 'workspace package.json and install them, then render the entry with `:::demo <path>`.',
    parameters: {
      path: {
        type: 'string',
        description: 'Entry path: absolute under the demo root (stable across steps), or relative to the request directory (for example `index.tsx`). Omit to only prepare the directory.',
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
          entry: { type: 'string' },
          errors: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['text'],
              properties: {
                text: { type: 'string' },
                file: { type: 'string' },
                line: { type: 'integer' },
                column: { type: 'integer' },
              },
            },
          },
        },
      },
      render: (_args, value) => {
        if (!value.ok) {
          const lines = value.errors.map(error => {
            const at = error.file === undefined ? '' : ` (${error.file}${error.line === undefined ? '' : `:${String(error.line)}`})`
            return `- ${error.text}${at}`
          })
          return [{ type: 'text', text: `Demo build failed.\nDirectory: ${value.dir}\n${lines.join('\n')}` }]
        }
        if (value.entry === undefined) {
          return [{
            type: 'text',
            text: `Demo request directory: ${value.dir}\nWrite the component there (for example index.tsx), `
              + 'then call demo_check with its path. Npm dependencies go in the workspace package.json next to it.',
          }]
        }
        return [{ type: 'text', text: `Demo build succeeded.\nEntry: ${value.entry}\nRender it with \`:::demo <path>\` in your reply.` }]
      },
    },
    async execute(args, exec) {
      const requested = args.path?.trim() ?? ''
      // An absolute entry is stable across the steps of one turn: check the same
      // file instead of creating a new request directory for the current step.
      if (requested !== '' && isAbsolute(requested)) {
        const entry = resolve(requested)
        if (!isInside(resolve(root), entry)) {
          return { ok: false, dir: dirname(entry), entry, errors: [{ text: `demo entry escapes the demo root: ${requested}` }] }
        }
        const built = await buildDemo(entry)
        return built.ok
          ? { ok: true, dir: dirname(entry), entry, errors: [] }
          : { ok: false, dir: dirname(entry), entry, errors: built.errors }
      }
      const facts = sessionFacts(exec)
      const workspace = workspaceName(facts.cwd)
      const request = facts.turn !== undefined && facts.step !== undefined
        ? requestId(facts.turn, facts.step)
        : `r${Date.now().toString(36)}`
      const dir = await createRequestDir(root, workspace, request)
      if (requested === '') return { ok: true, dir, errors: [] }
      const entry = resolve(dir, requested)
      if (!isInside(dir, entry)) {
        return { ok: false, dir, errors: [{ text: `demo entry escapes the request directory: ${requested}` }] }
      }
      const built = await buildDemo(entry)
      return built.ok
        ? { ok: true, dir, entry, errors: [] }
        : { ok: false, dir, entry, errors: built.errors }
    },
    presentCall: args => ({ card: 'generic', title: 'Check demo component', kind: 'other', rawInput: args }),
  }
}



