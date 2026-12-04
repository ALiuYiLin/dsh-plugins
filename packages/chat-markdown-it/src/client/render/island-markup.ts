/**
 * The island markup shared by fenced author components and `:::` containers.
 *
 * An island is inert HTML: the payload sits in a text-only script element and
 * an empty body waits for the Client half to mount the real React component.
 * Nothing in this markup executes.
 */
import { escapeHtml } from './escape.ts'

/** Islands whose payload is author source compiled by the Host. */
export const REACT_ISLAND_KIND = 'react'
/** Islands whose payload is a demo entry path bundled by the Host. */
export const DEMO_ISLAND_KIND = 'demo'
/** Islands whose payload is Mermaid diagram source rendered by the page. */
export const MERMAID_ISLAND_KIND = 'mermaid'
/** Islands whose payload is Markmap mindmap source rendered by the page. */
export const MARKMAP_ISLAND_KIND = 'markmap'

/**
 * Encode an island payload for the text-only script element that carries it.
 * @param text - payload text.
 * @returns its base64 UTF-8 encoding.
 */
export function encodeIslandSource(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

/**
 * Render one island.
 * @param kind - container kind, or {@link REACT_ISLAND_KIND}.
 * @param source - payload: author module source, or JSON container data.
 * @returns the island markup.
 */
export function renderIslandMarkup(kind: string, source: string): string {
  return `<div class="dsh-mdit-island" data-dsh-island="" data-dsh-island-kind="${escapeHtml(kind)}">`
    + `<script type="text/plain" data-dsh-island-source>${encodeIslandSource(source)}</script>`
    + '<div class="dsh-mdit-island-body" data-dsh-island-body></div>'
    + '</div>\n'
}



