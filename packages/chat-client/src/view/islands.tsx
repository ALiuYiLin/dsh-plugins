/**
 * Runtime loading of the components behind `:::` islands.
 *
 * A `react` island carries an author module; the Host compiles it and the page
 * imports the result. Every other kind carries rendered HTML plus a title and
 * mounts the Client half's callout card. Nothing here compiles or evaluates
 * author source in the page: the page only executes the module the Host
 * produced, and cards only receive HTML the renderer already produced.
 */
import { Component, createElement } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import * as ReactRuntime from 'react'
import * as jsxRuntime from 'react/jsx-runtime'
import {
  DEMO_ISLAND_KIND,
  MARKMAP_ISLAND_KIND,
  MERMAID_ISLAND_KIND,
  REACT_ISLAND_KIND,
} from '@dsh-plugins/mdit-contracts'
import { ContainerCard } from './containers.tsx'
import { DEFAULT_DEMO_LABELS, DemoShell } from './DemoShell.tsx'
import { MarkmapDiagram } from './MarkmapDiagram.tsx'
import type { MarkmapLabels } from './MarkmapDiagram.tsx'
import { MermaidDiagram } from './MermaidDiagram.tsx'
import type { MermaidLabels } from './MermaidDiagram.tsx'
import { demoLabel } from '@dsh-plugins/mdit-render'
import type { DemoLabels } from './DemoShell.tsx'

/** Global the compiled modules read React from. */
const RUNTIME_GLOBAL = '__dshMarkdownIslandRuntime'
/** Host route that compiles one author module. */
const COMPILE_URL = '/dsh-markdown-it/compile'
const ISLAND_SELECTOR = '[data-dsh-island]'
const BODY_SELECTOR = '[data-dsh-island-body]'
const SOURCE_SELECTOR = 'script[data-dsh-island-source]'
const MOUNTED_ATTRIBUTE = 'data-dsh-island-mounted'
const REACT_KIND = REACT_ISLAND_KIND
const DEMO_KIND = DEMO_ISLAND_KIND
const MERMAID_KIND = MERMAID_ISLAND_KIND
const MARKMAP_KIND = MARKMAP_ISLAND_KIND
/** Host route that bundles one demo entry. */
const DEMO_URL = '/dsh-markdown-it/demo'

/**
 * Install the React value compiled modules resolve at load time.
 */
export function installIslandRuntime(): void {
  ;(globalThis as Record<string, unknown>)[RUNTIME_GLOBAL] = { React: ReactRuntime, jsxRuntime }
}

/**
 * Decode the base64 UTF-8 island payload.
 * @param encoded - base64 payload from the island markup.
 * @returns the decoded text.
 */
function decodeSource(encoded: string): string {
  const binary = atob(encoded)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return new TextDecoder().decode(bytes)
}

/**
 * Ask the Host to compile one author module.
 * @param code - author module source ending in `export default`.
 * @returns the URL of the compiled module.
 */
async function compile(code: string): Promise<string> {
  const response = await fetch(COMPILE_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code }),
  })
  const value: unknown = await response.json().catch(() => undefined)
  if (!response.ok) {
    const detail = (value as { error?: unknown } | undefined)?.error
    throw new Error(typeof detail === 'string' ? detail : `compile failed (${String(response.status)})`)
  }
  const url = (value as { url?: unknown } | null)?.url
  if (typeof url !== 'string') throw new Error('compile response has no url')
  return url
}

// Kept behind a Function so the bundler leaves the runtime URL dynamic.
const dynamicImport = new Function('url', 'return import(url)') as (url: string) => Promise<unknown>

/** One demo island's payload. */
interface DemoPayload {
  readonly path: string
  readonly request?: { readonly turn?: number; readonly step?: number } | undefined
  readonly description: string
  readonly labels: DemoLabels
}

/**
 * Ask the Host to bundle one demo entry.
 * @param payload - entry path plus the request identity for relative paths.
 * @returns the URL of the bundled module.
 */
async function compileDemo(payload: DemoPayload): Promise<{ url: string; source: string; entry: string }> {
  const body: { path: string; turn?: number; step?: number } = { path: payload.path }
  if (payload.request?.turn !== undefined) body.turn = payload.request.turn
  if (payload.request?.step !== undefined) body.step = payload.request.step
  const response = await fetch(DEMO_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const value: unknown = await response.json().catch(() => undefined)
  if (!response.ok) {
    const errors = (value as { errors?: unknown } | null)?.errors
    const first = Array.isArray(errors) ? (errors[0] as { text?: unknown } | undefined)?.text : undefined
    throw new Error(typeof first === 'string' ? first : `demo failed (${String(response.status)})`)
  }
  const url = (value as { url?: unknown } | null)?.url
  if (typeof url !== 'string') throw new Error('demo response has no url')
  const source = (value as { source?: unknown } | null)?.source
  const entry = (value as { entry?: unknown } | null)?.entry
  return { url, source: typeof source === 'string' ? source : '', entry: typeof entry === 'string' ? entry : '' }
}

/**
 * Read one localized label, falling back to the English default.
 * @param record - the payload labels object.
 * @param key - label key.
 * @returns the label text.
 */
function labelOf(record: Record<string, unknown>, key: keyof DemoLabels): string {
  const value = record[key]
  return typeof value === 'string' ? value : DEFAULT_DEMO_LABELS[key]
}

/**
 * Parse a demo island's payload.
 * @param source - decoded JSON text.
 * @returns the entry path, request identity, description, and labels.
 * @throws when the payload is malformed.
 */
function parseDemoPayload(source: string): DemoPayload {
  const value: unknown = JSON.parse(source)
  const record = value as { path?: unknown; request?: unknown; description?: unknown; labels?: unknown } | null
  if (record === null || typeof record.path !== 'string') throw new Error('demo payload is invalid')
  const request = record.request as { turn?: unknown; step?: unknown } | null | undefined
  const labelRecord = (record.labels ?? {}) as Record<string, unknown>
  return {
    path: record.path,
    description: typeof record.description === 'string' ? record.description : '',
    labels: {
      loading: labelOf(labelRecord, 'loading'),
      open: labelOf(labelRecord, 'open'),
      openFailed: labelOf(labelRecord, 'openFailed'),
      copy: labelOf(labelRecord, 'copy'),
      copied: labelOf(labelRecord, 'copied'),
      viewSource: labelOf(labelRecord, 'viewSource'),
      hideSource: labelOf(labelRecord, 'hideSource'),
      collapse: labelOf(labelRecord, 'collapse'),
    },
    ...(request === null || request === undefined ? {} : {
      request: {
        ...(typeof request.turn === 'number' ? { turn: request.turn } : {}),
        ...(typeof request.step === 'number' ? { step: request.step } : {}),
      },
    }),
  }
}

/** One callout island's payload. */
interface ContainerPayload {
  readonly title: string
  readonly html: string
}

/**
 * Parse a callout payload.
 * @param source - decoded JSON text.
 * @returns the title and body HTML.
 * @throws when the payload is malformed.
 */
function parseContainerPayload(source: string): ContainerPayload {
  const value: unknown = JSON.parse(source)
  const record = value as { title?: unknown; html?: unknown } | null
  if (record === null || typeof record.title !== 'string' || typeof record.html !== 'string') {
    throw new Error('container payload is invalid')
  }
  return { title: record.title, html: record.html }
}

/**
 * Replace an island body with the loading box shown while the Host bundles the
 * demo and the page imports it.
 * @param target - the island body.
 * @param label - localized loading text.
 */
function showLoading(target: HTMLElement, label: string): void {
  const box = document.createElement('div')
  box.className = 'dsh-mdit-island__loading'
  const spinner = document.createElement('span')
  spinner.className = 'dsh-mdit-island__spinner'
  const text = document.createElement('span')
  text.textContent = label
  box.append(spinner, text)
  target.replaceChildren(box)
}

/** One Mermaid island's payload. */
interface MermaidPayload {
  readonly source: string
}

/**
 * Parse a Mermaid island's payload.
 * @param source - decoded JSON text.
 * @returns the diagram source.
 * @throws when the payload is malformed.
 */
function parseMermaidPayload(source: string): MermaidPayload {
  const value = JSON.parse(source) as { source?: unknown } | null
  if (value === null || typeof value.source !== 'string') throw new Error('mermaid payload is invalid')
  return { source: value.source }
}

/**
 * Parse a Markmap island's payload.
 * @param source - decoded JSON text.
 * @returns the mindmap Markdown source.
 * @throws when the payload is malformed.
 */
function parseMarkmapPayload(source: string): MermaidPayload {
  const value = JSON.parse(source) as { source?: unknown } | null
  if (value === null || typeof value.source !== 'string') throw new Error('markmap payload is invalid')
  return { source: value.source }
}

/**
 * Resolve the diagram toolbar labels through the plugin's locale binding.
 * @returns localized labels.
 */
function markmapLabels(): MarkmapLabels {
  return {
    loading: demoLabel('markmap.loading', 'Rendering mindmap…'),
    ariaLabel: demoLabel('markmap.ariaLabel', 'Markmap mindmap'),
    theme: demoLabel('markmap.theme', 'Node shape'),
    themeClassic: demoLabel('markmap.themeClassic', 'Classic'),
    themeCards: demoLabel('markmap.themeCards', 'Cards'),
    themeMinimal: demoLabel('markmap.themeMinimal', 'Minimal'),
    fullscreen: demoLabel('markmap.fullscreen', 'Fullscreen'),
    exitFullscreen: demoLabel('markmap.exitFullscreen', 'Exit fullscreen'),
    close: demoLabel('markmap.close', 'Close fullscreen'),
    fullscreenLabel: demoLabel('markmap.fullscreenLabel', 'Markmap mindmap fullscreen preview'),
  }
}

/**
 * Resolve the Mermaid toolbar labels through the plugin's locale binding.
 * @returns localized labels.
 */
function mermaidLabels(): MermaidLabels {
  return {
    reset: demoLabel('mermaid.reset', 'Reset'),
    fullscreen: demoLabel('mermaid.fullscreen', 'Fullscreen'),
    hint: demoLabel('mermaid.hint', 'Ctrl/Cmd + wheel to zoom · drag to pan'),
    fullscreenHint: demoLabel('mermaid.fullscreenHint', 'Ctrl/Cmd + wheel to zoom · drag to pan · Esc to close'),
    close: demoLabel('mermaid.close', 'Close fullscreen'),
    fullscreenLabel: demoLabel('mermaid.fullscreenLabel', 'Mermaid diagram fullscreen preview'),
    loading: demoLabel('mermaid.loading', 'Rendering diagram…'),
  }
}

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
 * A callout card injects its body after it commits, so nested islands mount
 * through a follow-up scan of the mounted subtree. The returned cleanup
 * unmounts every root, including the nested ones.
 * @param container - the rendered assistant document.
 * @returns a disposer unmounting every mounted island.
 */
export function mountIslands(container: HTMLElement): () => void {
  let disposed = false
  const roots: Root[] = []

  const mountWithin = (scope: ParentNode): void => {
    for (const island of scope.querySelectorAll<HTMLElement>(ISLAND_SELECTOR)) {
      if (island.hasAttribute(MOUNTED_ATTRIBUTE)) continue
      const target = island.querySelector<HTMLElement>(BODY_SELECTOR)
      const encoded = island.querySelector<HTMLScriptElement>(SOURCE_SELECTOR)?.textContent ?? ''
      if (target === null || encoded === '') continue
      island.setAttribute(MOUNTED_ATTRIBUTE, '')
      const kind = island.dataset.dshIslandKind ?? REACT_KIND
      void (async () => {
        try {
          if (kind === DEMO_KIND) {
            const payload = parseDemoPayload(decodeSource(encoded))
            if (payload.path.trim() === '') throw new Error('demo path is empty')
            showLoading(target, payload.labels.loading)
            const { url, source, entry } = await compileDemo(payload)
            const loaded = await dynamicImport(url) as { default?: ComponentType }
            if (disposed) return
            const Component = loaded.default
            if (Component === undefined) throw new Error('demo module has no default component')
            const root = createRoot(target)
            roots.push(root)
            root.render(createElement(
              IslandBoundary,
              null,
              createElement(DemoShell, {
                source,
                entry,
                descriptionHtml: payload.description,
                labels: payload.labels,
                children: createElement(Component),
              }),
            ))
            scheduleScan(target)
          } else if (kind === MERMAID_KIND) {
            const payload = parseMermaidPayload(decodeSource(encoded))
            const root = createRoot(target)
            roots.push(root)
            root.render(createElement(
              IslandBoundary,
              null,
              createElement(MermaidDiagram, { source: payload.source, labels: mermaidLabels() }),
            ))
          } else if (kind === MARKMAP_KIND) {
            const payload = parseMarkmapPayload(decodeSource(encoded))
            const root = createRoot(target)
            roots.push(root)
            root.render(createElement(
              IslandBoundary,
              null,
              createElement(MarkmapDiagram, { source: payload.source, labels: markmapLabels() }),
            ))
          } else if (kind === REACT_KIND) {
            const url = await compile(decodeSource(encoded))
            const loaded = await dynamicImport(url) as { default?: ComponentType }
            if (disposed) return
            const Component = loaded.default
            if (Component === undefined) throw new Error('compiled module has no component')
            const root = createRoot(target)
            roots.push(root)
            root.render(createElement(IslandBoundary, null, createElement(Component)))
          } else {
            const payload = parseContainerPayload(decodeSource(encoded))
            if (disposed) return
            const root = createRoot(target)
            roots.push(root)
            root.render(createElement(
              IslandBoundary,
              null,
              createElement(ContainerCard, { kind, title: payload.title, html: payload.html }),
            ))
          }
          scheduleScan(target)
        } catch (error) {
          target.textContent = error instanceof Error ? error.message : String(error)
          target.classList.add('dsh-mdit-island__error')
        }
      })()
    }
  }

  /** Scan a just-mounted subtree after React commits it (two frames: root commit, then HTML injection). */
  const scheduleScan = (scope: ParentNode): void => {
    const scan = (): void => {
      if (!disposed) mountWithin(scope)
    }
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => { requestAnimationFrame(scan) })
    } else {
      setTimeout(scan, 0)
    }
  }

  mountWithin(container)
  return () => {
    disposed = true
    for (const root of roots) root.unmount()
  }
}



