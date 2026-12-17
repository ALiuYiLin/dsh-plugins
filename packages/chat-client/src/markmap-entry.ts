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
import { builtinThemes, cardsTheme } from '@markmap/render'
import { Markmap } from '@markmap/view'
import { createToolbar } from '@markmap/toolbar'
import type { Toolbar } from '@markmap/toolbar'

/** Node shapes the chat toolbar can switch between. */
export type MarkmapThemeName = 'classic' | 'cards' | 'minimal'

/** Options the chat island passes to one map. */
export interface MarkmapRenderOptions {
  /** Map palette; follows the application theme. */
  readonly theme?: 'light' | 'dark'
  /** Node shape theme; defaults to cards. */
  readonly themeName?: MarkmapThemeName
  /** Show the zoom / fit / expand-all / level toolbar; defaults to true. */
  readonly toolbar?: boolean
  /** Initial fold depth; absent expands every node. */
  readonly foldLevel?: number
  /** Fold, update, and fit animation length in milliseconds. */
  readonly duration?: number
}

/** One mounted map; destroying it removes the toolbar and SVG content. */
export interface MarkmapHandle {
  /** Fit the current drawing into its stage. */
  fit(): void
  destroy(): void
}

/** Structural subset of the tree used to measure its deepest level. */
interface TreeLike {
  readonly children?: readonly TreeLike[]
}

/**
 * Deepest node level in the whole tree, with the root at 0.
 * @param node - tree root.
 * @param depth - current depth.
 * @returns the deepest node depth.
 */
function deepestLevel(node: TreeLike | undefined, depth = 0): number {
  if (node === undefined) return depth
  const children = node.children ?? []
  if (children.length === 0) return depth
  return Math.max(...children.map(child => deepestLevel(child, depth + 1)))
}

/**
 * Parse Markdown and draw one mindmap into an existing SVG.
 * @param svg - target SVG element owned by the caller.
 * @param toolbarElement - container for the toolbar, or null to skip it.
 * @param source - Markdown source: headings and list items become nodes.
 * @param options - theme, toolbar, fold depth, and animation settings.
 * @returns a handle that fits or tears the map down.
 */
export function renderMarkmap(
  svg: SVGSVGElement,
  toolbarElement: HTMLElement | null,
  source: string,
  options: MarkmapRenderOptions = {},
): MarkmapHandle {
  const { root } = parse(source)
  const map = Markmap.create(svg, root, {
    theme: options.themeName === undefined ? cardsTheme : builtinThemes[options.themeName] ?? cardsTheme,
    colorScheme: options.theme ?? 'light',
    duration: options.duration ?? 300,
    // A fullscreen stage is much larger than the chat card; a low fit cap would
    // leave the map sitting small in the middle of the preview.
    fitMaxScale: 3,
    ...(options.foldLevel === undefined ? {} : { foldLevel: options.foldLevel }),
  })
  // D3's default wheel step zooms too far for a chat-sized map. Aim for about
  // 10% per wheel notch: one notch is ~100px, or ~3 lines in line-delta mode.
  map.zoomBehavior.wheelDelta((event: WheelEvent) => {
    const notch = event.deltaMode === 1 ? 3 : 100
    return Math.log2(1.1) * (-event.deltaY / notch)
  })
  let controls: Toolbar | undefined
  if (options.toolbar !== false && toolbarElement !== null) {
    controls = createToolbar(map, { items: ['zoom-in', 'zoom-out', 'fit', 'expand-all'] })
    // The shipped `fold-level` item only counts the deepest node *with
    // children*, so a root -> child -> leaf chain offers Level 1 and hides the
    // leaf without ever offering Level 2. Build the menu from the deepest node
    // instead, so every level that can reveal leaves is selectable.
    const doc = svg.ownerDocument
    const maxLevel = deepestLevel(map.tree as unknown as TreeLike | undefined)
    const level = doc.createElement('select')
    level.title = 'Fold to level'
    level.setAttribute('aria-label', level.title)
    const placeholder = doc.createElement('option')
    placeholder.value = ''
    placeholder.textContent = 'Level'
    level.append(placeholder)
    for (let value = 1; value <= maxLevel; value += 1) {
      const choice = doc.createElement('option')
      choice.value = `${value}`
      choice.textContent = `${value}`
      level.append(choice)
    }
    level.disabled = maxLevel === 0
    level.addEventListener('change', () => {
      if (level.value !== '') map.foldToLevel(Number(level.value))
      level.value = ''
    })
    controls.element.append(level)
    toolbarElement.replaceChildren(controls.element)
  }
  // The stage has no size until the browser lays it out; fit after that frame.
  const frame = requestAnimationFrame(() => { map.fit() })
  return {
    fit(): void {
      map.fit()
    },
    destroy(): void {
      cancelAnimationFrame(frame)
      controls?.destroy()
      map.destroy()
      toolbarElement?.replaceChildren()
      svg.replaceChildren()
    },
  }
}
