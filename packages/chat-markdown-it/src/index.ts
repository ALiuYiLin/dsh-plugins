/**
 * Host half of the bundle.
 *
 * The Chat renderer runs in the browser, but the browser cannot compile TSX.
 * This half owns the compile service the Client half calls for fenced `jsx`
 * blocks: the page posts the component body, receives a module URL, and
 * imports the compiled component.
 */
import { registerIslandRoutes } from './host/server.ts'
import type { HostWebServer } from './host/server.ts'

/** The profile service this Host half needs: no Web page, no compile route. */
export const inject = ['webServer']

/** Cordis Host context subset this plugin reads. */
export interface HostContext {
  /** The profile's HTTP server. */
  readonly webServer: HostWebServer
  /**
   * @param callback - resource setup returning an optional disposer.
   * @returns a disposer removing the effect.
   */
  effect(callback: () => (() => void) | void): () => void
}

/**
 * Register the island compile and module routes.
 * @param ctx - Host root context.
 */
export function apply(ctx: HostContext): void {
  ctx.effect(() => registerIslandRoutes(ctx.webServer))
}
