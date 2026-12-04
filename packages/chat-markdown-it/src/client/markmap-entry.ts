/**
 * Standalone browser artifact: the Markmap runtime.
 *
 * The renderer bundle never imports Markmap directly. The Host serves this
 * module on the first mindmap, and the page dynamic-imports it, so replies
 * without maps do not pay the Markmap, d3, and toolbar download cost.
 *
 * The API is imperative: the island component owns one SVG and one toolbar
 * element, and the returned handle tears the map down when the component
 * unmounts or the theme changes.
 */
import { parse } from '@markmap/parse'
import { classicTheme } from '@markmap/render'
import { Markmap } from '@markmap/view'
import { createToolbar } from '@markmap/toolbar'
import type { Toolbar } from '@markmap/toolbar'

/** Options the chat island passes to one map. */
export interface MarkmapRenderOptions {
  /** Map palette; follows the application theme. */
  readonly theme?: 'light' | 'dark'
  /** Show the zoom / fit / expand-all toolbar; defaults to true. */
  readonly toolbar?: boolean
  /** Initial fold depth; absent expands every node. */
  readonly foldLevel?: number
  /** Fold, update, and fit animation length in milliseconds. */
  readonly duration?: number
}

/** One mounted map; destroying it removes the toolbar and SVG content. */
export interface MarkmapHandle {
  destroy(): void
}

/**
 * Parse Markdown and draw one mindmap into an existing SVG.
 * @param svg - target SVG element owned by the caller.
 * @param toolbarElement - container for the toolbar, or null to skip it.
 * @param source - Markdown source: headings and list items become nodes.
 * @param options - theme, toolbar, fold depth, and animation settings.
 * @returns a handle that tears the map down.
 */
export function renderMarkmap(
  svg: SVGSVGElement,
  toolbarElement: HTMLElement | null,
  source: string,
  options: MarkmapRenderOptions = {},
): MarkmapHandle {
  const { root } = parse(source)
  const map = Markmap.create(svg, root, {
    // Classic is Markmap's underlined-label look; the cards theme turns every
    // node into a rounded box, which is not what chat prose should look like.
    theme: classicTheme,
    colorScheme: options.theme ?? 'light',
    duration: options.duration ?? 300,
    ...(options.foldLevel === undefined ? {} : { foldLevel: options.foldLevel }),
  })
  let controls: Toolbar | undefined
  if (options.toolbar !== false && toolbarElement !== null) {
    controls = createToolbar(map, { items: ['zoom-in', 'zoom-out', 'fit', 'expand-all'] })
    toolbarElement.replaceChildren(controls.element)
  }
  // The stage has no size until the browser lays it out; fit after that frame.
  const frame = requestAnimationFrame(() => { map.fit() })
  return {
    destroy(): void {
      cancelAnimationFrame(frame)
      controls?.destroy()
      map.destroy()
      toolbarElement?.replaceChildren()
      svg.replaceChildren()
    },
  }
}
