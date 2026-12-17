/**
 * Host half of the bundle.
 *
 * The renderer and the inline TSX transpiler run in the browser. This half is
 * deliberately thin: it serves static demo sites for sandboxed iframes, serves
 * the lazy browser modules and KaTeX fonts, and registers `demo_check` plus the
 * `chat-markdown` skill that tells the model what to render inline.
 */
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEMO_DIRECTORY, createDemoCheckTool, registerIslandRoutes } from '@dsh-plugins/chat-host'
import type { HostWebServer, ToolsService } from '@dsh-plugins/chat-host'
import { registerChatMarkdownSkill } from './skill.ts'

/** The profile service this Host half needs: the profile's HTTP server. */
export const inject = ['webServer']

/** Cordis Host context subset this plugin reads. */
export interface HostContext {
  /** Profile base directory URL; demo workspaces live below it. */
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

/** Register the static routes and the demo check tool. */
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
