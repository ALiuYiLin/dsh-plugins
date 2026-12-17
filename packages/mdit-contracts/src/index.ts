/**
 * Shared contracts between the Markdown renderer, the Node compiler, and the
 * browser client. This package has no runtime dependencies.
 */

/** Islands whose payload is author source compiled by the Host. */
export const REACT_ISLAND_KIND = 'react'
/** Islands whose payload is a demo entry id bundled by the Host. */
export const DEMO_ISLAND_KIND = 'demo'
/** Islands whose payload is Mermaid diagram source rendered by the page. */
export const MERMAID_ISLAND_KIND = 'mermaid'
/** Islands whose payload is Markmap mindmap source rendered by the page. */
export const MARKMAP_ISLAND_KIND = 'markmap'

/** The four island kinds the renderer emits. */
export type IslandKind =
  | typeof REACT_ISLAND_KIND
  | typeof DEMO_ISLAND_KIND
  | typeof MERMAID_ISLAND_KIND
  | typeof MARKMAP_ISLAND_KIND

/** Locale seat bound to a renderer that names a locale namespace. */
export interface Translate {
  (key: string, params?: Record<string, string | number>): string
}

/** Request body for POST /dsh-markdown-it/compile. */
export interface CompileRequest {
  readonly code: string
}

/** Successful response from the compile route. */
export interface CompileResponse {
  readonly url: string
}

/** Request body for POST /dsh-markdown-it/demo. */
export interface DemoRequest {
  readonly path: string
  readonly turn?: number | undefined
  readonly step?: number | undefined
}

/** Successful response from the demo route. */
export interface DemoResponse {
  readonly url: string
  readonly source: string
  readonly entry: string
}
