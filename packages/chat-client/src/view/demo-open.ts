/**
 * Open a built demo entry in DSH's own right-Sidebar Browser tab.
 *
 * The browser tab is the only opener used by the demo card. Its HTTP(S) URL
 * points at the same static route the chat iframe preview loads, so the
 * sidebar page is a normal navigation instead of a new OS application.
 */
import type { SidebarRightService } from '../contracts.ts'

let sidebarRight: SidebarRightService | undefined

/**
 * Adopt the DSH sidebar service for the lifetime of the client plugin.
 * @param service - the `sidebarRight` service, or undefined on cleanup.
 */
export function setDemoSidebarRight(service: SidebarRightService | undefined): void {
  sidebarRight = service
}

/** Same-origin Host descriptor for the loopback-only demo preview server. */
const DEMO_BROWSER_ORIGIN_PATH = '/dsh-markdown-it/demo-origin'

/**
 * Build the absolute HTTP URL for one demo's built entry on a preview origin.
 * @param origin - HTTP(S) origin of the static demo server.
 * @param id - stable demo id.
 * @returns the URL loaded by the right-Sidebar Browser tab.
 */
export function demoEntryUrl(origin: string, id: string): string {
  return new URL(`/dsh-markdown-it/demo/${encodeURIComponent(id)}/dist/index.html`, origin).href
}

/**
 * Ask the Host for the current loopback demo origin. The DSH API origin fence
 * rejects cross-site navigation from the desktop app, so Browser tabs use this
 * separate static-only origin instead.
 * @returns the HTTP(S) demo origin.
 */
async function demoBrowserOrigin(): Promise<string> {
  const response = await fetch(DEMO_BROWSER_ORIGIN_PATH, { cache: 'no-store' })
  if (!response.ok) throw new Error(`demo origin request failed (${String(response.status)})`)
  const value = await response.json() as { origin?: unknown } | null
  if (typeof value?.origin !== 'string') throw new Error('demo origin response has no origin')
  const url = new URL(value.origin)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('demo origin is not HTTP(S)')
  return url.origin
}

/**
 * Open the demo in a DSH right-Sidebar Browser tab.
 * @param id - stable demo id.
 * @returns whether the sidebar service accepted the navigation.
 */
export async function openDemoInSidebar(id: string): Promise<boolean> {
  if (sidebarRight === undefined || typeof sidebarRight.openTab !== 'function') return false
  try {
    const origin = await demoBrowserOrigin()
    sidebarRight.openTab('browser', { params: { url: demoEntryUrl(origin, id) } })
    return true
  } catch {
    // The browser tab type may be disabled in a web profile.
    return false
  }
}
