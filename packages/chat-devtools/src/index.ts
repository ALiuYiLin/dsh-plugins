/**
 * Host half of chat-devtools.
 *
 * The plugin exposes the `/chat-dev` human command and a same-origin fixture
 * descriptor route. The command never starts a model turn: the Client
 * commandview consumes the descriptor and renders fixtures through the real
 * chat-markdown-it preview component.
 */
import { fileURLToPath } from 'node:url'
import { DEFAULT_DELAY_MS, FIXTURE_ROUTE_PATH, COMMAND_NAME, parseFixtureSelection } from './contracts.ts'
import type { FixturesPayload } from './contracts.ts'
import { loadFixtures, selectFixtures } from './fixtures.ts'
import { provisionDemoFixtures } from './demo-fixtures.ts'

/** The command registry subset this Host plugin reads. */
interface CommandsService {
  register(definition: {
    readonly name: string
    readonly description: string
    readonly input?: { readonly hint: string }
    readonly handler: (invocation: { readonly rawInput: string }) => Promise<CommandResult> | CommandResult
  }): () => void
}

/** Minimal command result from `@deepseek-ai/dsh-commands`. */
interface CommandResult {
  readonly kind: 'success' | 'error'
  readonly text: string
}

/** Same-origin HTTP route registration subset. */
interface WebRouteOptions {
  readonly path: string
  readonly kind: 'exact' | 'prefix'
  readonly auth?: 'anonymous' | 'required' | 'deny'
  readonly handler: (req: HostRequest, res: HostResponse) => void | Promise<void>
}

/** Minimal request shape needed by the descriptor route. */
interface HostRequest {
  readonly method?: string
}

/** Minimal response shape needed by the descriptor route. */
interface HostResponse {
  writeHead(status: number, headers: Record<string, string>): void
  end(body?: string): void
}

/** Host service used to publish the static fixture descriptor. */
interface WebServerService {
  register(route: WebRouteOptions): () => void
}

/** The Cordis Host context subset this bundle reads. */
export interface DevtoolsHostContext {
  readonly commands: CommandsService
  readonly webServer?: WebServerService | undefined
  /** Profile base directory URL; bundled demo sites are provisioned below it. */
  readonly baseUrl?: string | undefined
  get?(name: string): unknown
  inject?(dependencies: string[], callback: (scope: DevtoolsHostContext) => void): void
  effect(callback: () => (() => void) | void): () => void
}

/** Host services this plugin waits for; webServer is adopted opportunistically. */
export const inject = ['commands']

/**
 * Read the fixture descriptor for the Client commandview.
 * @returns fixture payload with the playback delay.
 */
export async function readFixturesPayload(): Promise<FixturesPayload> {
  return { fixtures: await loadFixtures(), delayMs: DEFAULT_DELAY_MS }
}

/**
 * Execute one `/chat-dev` command without any model work.
 * @param rawInput - free-form command input.
 * @returns a command result; errors leave the file list untouched.
 */
export async function executeChatDevCommand(rawInput: string, profileDir?: string): Promise<CommandResult> {
  let fixtures
  try {
    fixtures = await loadFixtures()
  } catch (error) {
    return { kind: 'error', text: `chat-devtools: could not read fixtures: ${error instanceof Error ? error.message : String(error)}` }
  }
  if (fixtures.length === 0) return { kind: 'error', text: 'chat-devtools: no .md fixtures found' }
  const selection = parseFixtureSelection(rawInput)
  if (selection.kind === 'list') {
    return { kind: 'success', text: `chat-devtools: ${fixtures.length} fixture(s): ${fixtures.map(fixture => fixture.file).join(', ')}` }
  }
  if (selection.kind === 'stop') return { kind: 'success', text: 'chat-devtools: stopping fixture playback' }
  const selected = selectFixtures(fixtures, selection)
  if (selected.length === 0) {
    return { kind: 'error', text: `chat-devtools: no fixture matches "${rawInput.trim()}"` }
  }
  if (profileDir !== undefined) {
    try {
      const provisioned = await provisionDemoFixtures(profileDir)
      if (provisioned.conflicts.length > 0) {
        return {
          kind: 'error',
          text: `chat-devtools: demo id conflict for ${provisioned.conflicts.join(', ')}; remove the non-devtools directory under <profile>/demo/chat-devtools/ or rename the id`,
        }
      }
    } catch (error) {
      return {
        kind: 'error',
        text: `chat-devtools: could not provision demo fixtures: ${error instanceof Error ? error.message : String(error)}`,
      }
    }
  }
  return {
    kind: 'success',
    text: `chat-devtools: replaying ${String(selected.length)} fixture(s): ${selected.map(fixture => fixture.file).join(', ')}`,
  }
}

/**
 * Register `/chat-dev` and the same-origin fixture descriptor route.
 * @param ctx - Host plugin context.
 */
export function apply(ctx: DevtoolsHostContext): void {
  const profileDir = ctx.baseUrl === undefined ? undefined : fileURLToPath(ctx.baseUrl)
  ctx.effect(() => ctx.commands.register({
    name: COMMAND_NAME,
    description: 'Play Markdown fixtures through chat-markdown-it',
    input: { hint: '[all | list | stop | fixture-name...]' },
    handler: ({ rawInput }) => executeChatDevCommand(rawInput, profileDir),
  }))

  const registerRoute = (scope: DevtoolsHostContext): void => {
    const webServer = scope.webServer
      ?? (typeof scope.get === 'function' ? scope.get('webServer') as WebServerService | undefined : undefined)
    if (webServer === undefined) return
    scope.effect(() => webServer.register({
      path: FIXTURE_ROUTE_PATH,
      kind: 'exact',
      auth: 'anonymous',
      handler: async (req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.writeHead(405, { 'content-type': 'application/json; charset=utf-8' })
          res.end(JSON.stringify({ error: 'method not allowed' }))
          return
        }
        try {
          const payload = await readFixturesPayload()
          res.writeHead(200, {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
          })
          res.end(req.method === 'HEAD' ? undefined : JSON.stringify(payload))
        } catch (error) {
          res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' })
          res.end(JSON.stringify({ error: error instanceof Error ? error.message : 'could not read fixtures' }))
        }
      },
    }))
  }
  if (typeof ctx.inject === 'function') ctx.inject(['webServer'], registerRoute)
  else registerRoute(ctx)
}

export type { FixturesPayload, FixtureFile, FixtureSelection } from './contracts.ts'
export { COMMAND_NAME, DEFAULT_DELAY_MS, FIXTURE_ROUTE_PATH, parseFixtureSelection } from './contracts.ts'
export { DEFAULT_FIXTURES_DIR, loadFixtures, selectFixtures } from './fixtures.ts'
export { BUNDLED_DEMO_FIXTURES_DIR, BUILTIN_DEMO_MARKER, BUILTIN_DEMO_WORKSPACE, provisionDemoFixtures } from './demo-fixtures.ts'
