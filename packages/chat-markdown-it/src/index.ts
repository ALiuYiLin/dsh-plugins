/**
 * Host half of the bundle.
 *
 * The Chat renderer runs in the browser, but the browser cannot compile TSX or
 * bundle a demo. This half owns both compile services the Client half calls:
 * the page posts an inline module or a demo path, receives a module URL, and
 * imports the compiled component. It also registers `demo_check`, the
 * model-facing compile check for demo files, and the `chat-markdown` skill that
 * tells the model to render Markmap, Mermaid, KaTeX, and components inline.
 */
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEMO_DIRECTORY } from './host/demo.ts'
import { createDemoCheckTool } from './host/demo-tool.ts'
import type { ToolsService } from './host/demo-tool.ts'
import { registerIslandRoutes } from './host/server.ts'
import type { HostWebServer } from './host/server.ts'
import { registerChatMarkdownSkill } from './skill.ts'

/** The profile service this Host half needs: no Web page, no compile route. */
export const inject = ['webServer']

/** Cordis Host context subset this plugin reads. */
export interface HostContext {
  /** Directory URL of this plugin entry; demo workspaces live below it. */
  readonly baseUrl?: string | undefined
  /** The profile's HTTP server. */
  readonly webServer: HostWebServer
  /**
   * @param name - service name.
   * @returns the service, or undefined when absent.
   */
  get(name: string): unknown
  /**
   * @param callback - resource setup returning an optional disposer.
   * @returns a disposer removing the effect.
   */
  effect(callback: () => (() => void) | void): () => void
  /** Optional host logger for a skill file or registration failure. */
  logger?: { warn(message: string): void }
}

/**
 * Register the compile routes and the demo check tool.
 * @param ctx - Host root context.
 */
export function apply(ctx: HostContext): void {
  const baseDir = ctx.baseUrl === undefined ? process.cwd() : fileURLToPath(ctx.baseUrl)
  const demoRoot = join(baseDir, DEMO_DIRECTORY)
  ctx.effect(() => registerIslandRoutes(ctx.webServer, demoRoot))
  // The tool is optional: a profile without an agent tools service still serves
  // demos, it just cannot offer the model-facing compile check.
  const tools = ctx.get('tools') as ToolsService | undefined
  if (tools !== undefined) ctx.effect(() => tools.register(createDemoCheckTool(demoRoot)))
  // Register the shipped capability note when the profile has a skill registry.
  registerChatMarkdownSkill(ctx)
}
