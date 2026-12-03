/**
 * Runtime loading of author components compiled by the Host half.
 *
 * A `jsx` fence renders as an inert island: the author body sits inside a
 * text-only script element and a body element waits for its component. Once a
 * settled row is on screen, this module posts each author body to the Host
 * compile route, imports the returned module, and mounts it as a React root
 * inside that body. Nothing here compiles or evaluates author source in the
 * page; the page only executes the module the Host produced.
 */
import { Component, createElement } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import * as ReactRuntime from 'react'

/** Global the compiled modules read React from. */
const RUNTIME_GLOBAL = '__dshMarkdownIslandRuntime'
/** Host route that compiles one author body. */
const COMPILE_URL = '/dsh-markdown-it/compile'
const ISLAND_SELECTOR = '[data-dsh-island]'
const BODY_SELECTOR = '[data-dsh-island-body]'
const SOURCE_SELECTOR = 'script[data-dsh-island-source]'

/**
 * Install the React value compiled modules resolve at load time.
 */
export function installIslandRuntime(): void {
  ;(globalThis as Record<string, unknown>)[RUNTIME_GLOBAL] = { React: ReactRuntime }
}

/**
 * Decode the base64 UTF-8 author source.
 * @param encoded - base64 body from the island markup.
 * @returns the author TSX source.
 */
function decodeSource(encoded: string): string {
  const binary = atob(encoded)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return new TextDecoder().decode(bytes)
}

/**
 * Ask the Host to compile one author body.
 * @param code - author TSX component body.
 * @returns the URL of the compiled module.
 */
async function compile(code: string): Promise<string> {
  const response = await fetch(COMPILE_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code }),
  })
  if (!response.ok) throw new Error(`compile failed (${String(response.status)})`)
  const value: unknown = await response.json()
  const url = (value as { url?: unknown } | null)?.url
  if (typeof url !== 'string') throw new Error('compile response has no url')
  return url
}

// Kept behind a Function so the bundler leaves the runtime URL dynamic.
const dynamicImport = new Function('url', 'return import(url)') as (url: string) => Promise<unknown>

/** Error boundary: a failing component reports itself instead of taking the row down. */
class IslandBoundary extends Component<{ readonly children: ReactNode }, { readonly error: string | null }> {
  static getDerivedStateFromError(error: unknown): { error: string } {
    return { error: error instanceof Error ? error.message : String(error) }
  }

  override state = { error: null as string | null }

  override render(): ReactNode {
    if (this.state.error !== null) {
      return createElement('div', { className: 'dsh-mdit-island__error' }, this.state.error)
    }
    return this.props.children
  }
}

/**
 * Compile and mount every island inside a settled row.
 *
 * Rows re-render their HTML when the transcript changes; the returned cleanup
 * unmounts the roots so a replaced row cannot leave live components behind.
 * @param container - the rendered assistant document.
 * @returns a disposer unmounting every mounted island.
 */
export function mountIslands(container: HTMLElement): () => void {
  let disposed = false
  const roots: Root[] = []
  for (const island of container.querySelectorAll<HTMLElement>(ISLAND_SELECTOR)) {
    const target = island.querySelector<HTMLElement>(BODY_SELECTOR)
    const encoded = island.querySelector<HTMLScriptElement>(SOURCE_SELECTOR)?.textContent ?? ''
    if (target === null || encoded === '') continue
    void (async () => {
      try {
        const url = await compile(decodeSource(encoded))
        const loaded = await dynamicImport(url) as { default?: ComponentType }
        if (disposed) return
        const Component = loaded.default
        if (Component === undefined) throw new Error('compiled module has no component')
        const root = createRoot(target)
        roots.push(root)
        root.render(createElement(IslandBoundary, null, createElement(Component)))
      } catch (error) {
        target.textContent = error instanceof Error ? error.message : String(error)
        target.classList.add('dsh-mdit-island__error')
      }
    })()
  }
  return () => {
    disposed = true
    for (const root of roots) root.unmount()
  }
}


