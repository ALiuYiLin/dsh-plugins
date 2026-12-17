/**
 * `demo_check`: the model-facing compile check for demo components.
 *
 * The tool creates the request directory, accepts an optional entry path, and
 * returns the directory plus esbuild diagnostics. The model writes files under
 * the returned directory, retries the check until it passes, then renders the
 * entry with `:::demo <path>`.
 */
import { basename, dirname, isAbsolute, relative, resolve } from 'node:path'
import { buildDemo, createDemoId, createRequestDir, isDemoId, requestId, workspaceName } from './demo.ts'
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
  readonly id?: string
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
  readonly execute: (args: { path?: string; id?: string }, exec: unknown) => Promise<DemoCheckValue>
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
    description: 'Prepare or compile a demo component for the conversation. Without `path`, create a '
      + 'demo directory with a stable id and return the id, directory, and workspace package.json location. '
      + 'Write the entry there, then call demo_check with that `id` and a relative `path` to compile it and return '
      + 'esbuild diagnostics. Add npm dependencies in the workspace package.json and install them, then render '
      + 'the demo with a `:::demo` block and the id on its own line.',
    parameters: {
      id: {
        type: 'string',
        description: 'Stable demo id returned by the prepare call. Required for a relative `path`; absolute paths may omit it.',
      },
      path: {
        type: 'string',
        description: 'Entry path: absolute under the demo root, or a file inside the demo id directory (for example `index.tsx`). Omit to only prepare or retrieve the directory.',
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
          const id = value.id === undefined ? '' : `\nDemo id: ${value.id}`
          return [{ type: 'text', text: `Demo build failed.${id}\nDirectory: ${value.dir}\n${lines.join('\n')}` }]
        }
        const demoRef = value.id !== undefined && isDemoId(value.id)
          ? value.id
          : value.entry
        if (value.entry === undefined) {
          return [{
            type: 'text',
            text: `Demo directory: ${value.dir}\nDemo id: ${value.id ?? '(unknown)'}\n`
              + 'Write the component there (for example index.tsx), then call demo_check with '
              + `id "${value.id ?? '<id>'}" and path "index.tsx". Npm dependencies go in the workspace package.json next to it.\n`
              + `Render with:\n:::demo\n${demoRef ?? '<id>'}\n:::`,
          }]
        }
        return [{
          type: 'text',
          text: `Demo build succeeded.\nDemo id: ${value.id ?? '(absolute path)'}\nEntry: ${value.entry}\n`
            + `Render with:\n:::demo\n${demoRef ?? value.entry}\n:::`,
        }]
      },
    },
    async execute(args, exec) {
      const requested = args.path?.trim() ?? ''
      const idArg = args.id?.trim() ?? ''
      const facts = sessionFacts(exec)
      const workspace = workspaceName(facts.cwd)
      const rootPath = resolve(root)

      // A supplied id makes the directory stable across every later step.
      if (idArg !== '') {
        if (!isDemoId(idArg)) {
          return { ok: false, dir: rootPath, id: idArg, errors: [{ text: `invalid demo id: ${idArg}` }] }
        }
        const dir = await createRequestDir(root, workspace, idArg)
        if (requested === '') return { ok: true, dir, id: idArg, errors: [] }
        const entry = resolve(dir, requested)
        if (!isInside(dir, entry)) {
          return { ok: false, dir, id: idArg, entry, errors: [{ text: `demo entry escapes the demo directory: ${requested}` }] }
        }
        const built = await buildDemo(entry)
        return built.ok
          ? { ok: true, dir, id: idArg, entry, errors: [] }
          : { ok: false, dir, id: idArg, entry, errors: built.errors }
      }

      // An absolute entry is also stable across steps; infer its demo id from
      // the directory so the render advice can still point at a short id.
      if (requested !== '' && isAbsolute(requested)) {
        const entry = resolve(requested)
        if (!isInside(rootPath, entry)) {
          return { ok: false, dir: dirname(entry), entry, errors: [{ text: `demo entry escapes the demo root: ${requested}` }] }
        }
        const id = basename(dirname(entry))
        const built = await buildDemo(entry)
        return built.ok
          ? { ok: true, dir: dirname(entry), id, entry, errors: [] }
          : { ok: false, dir: dirname(entry), id, entry, errors: built.errors }
      }

      // Backward compatibility for an old relative call: use the request id,
      // but the result still points at an absolute entry for rendering.
      if (requested !== '') {
        const fallback = facts.turn !== undefined && facts.step !== undefined
          ? requestId(facts.turn, facts.step)
          : createDemoId()
        const dir = await createRequestDir(root, workspace, fallback)
        const entry = resolve(dir, requested)
        if (!isInside(dir, entry)) {
          return { ok: false, dir, id: fallback, errors: [{ text: `demo entry escapes the demo directory: ${requested}` }] }
        }
        const built = await buildDemo(entry)
        return built.ok
          ? { ok: true, dir, id: fallback, entry, errors: [] }
          : { ok: false, dir, id: fallback, entry, errors: built.errors }
      }

      const id = createDemoId()
      const dir = await createRequestDir(root, workspace, id)
      return { ok: true, dir, id, errors: [] }
    },
    presentCall: args => ({ card: 'generic', title: 'Check demo component', kind: 'other', rawInput: args }),
  }
}



