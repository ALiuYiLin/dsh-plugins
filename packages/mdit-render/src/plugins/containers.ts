/**
 * `:::` containers for assistant Markdown.
 *
 * `::: react` carries an author module and renders as a component island in
 * place. Every other name is a callout whose Markdown body renders to HTML and
 * mounts through the Client half's card component.
 */
import type MarkdownIt from 'markdown-it'
import type { MarkdownEnv } from '../env.ts'
import { DEMO_ISLAND_KIND, MARKMAP_ISLAND_KIND, MERMAID_ISLAND_KIND, REACT_ISLAND_KIND, renderIslandMarkup } from '../island-markup.ts'
import { demoLabel } from '../demo-labels.ts'

/** Callout kinds the Client half ships a card for. */
export const CONTAINER_KINDS = [
  'tip', 'info', 'warning', 'danger', 'note', 'important', 'caution', 'details',
] as const

/** One callout kind. */
export type ContainerKind = typeof CONTAINER_KINDS[number]

/** Titles used when the render env carries none for a kind. */
const DEFAULT_TITLES: Readonly<Record<ContainerKind, string>> = {
  tip: 'TIP',
  info: 'INFO',
  warning: 'WARNING',
  danger: 'DANGER',
  note: 'NOTE',
  important: 'IMPORTANT',
  caution: 'CAUTION',
  details: 'Details',
}

/** `::: name [title]` opening line. */
const OPEN_PATTERN = /^:::\s*([a-z][\w-]*)(?:\s+(.*))?$/iu
/** `:::` closing line. */
const CLOSE_PATTERN = /^:::\s*$/u

/**
 * Read one container's display title.
 * @param kind - container name.
 * @param env - render context carrying localized titles.
 * @returns the authored title, the localized default, or the kind itself.
 */
function containerTitle(kind: string, env: MarkdownEnv): string {
  const titles = env.containerTitles as Record<string, string | undefined> | undefined
  return titles?.[kind] ?? (DEFAULT_TITLES as Record<string, string | undefined>)[kind] ?? kind
}

/**
 * Render one container token: an author component for `react`, a card island
 * for every other name.
 * @param token - the container token.
 * @param env - render context.
 * @param md - the instance, used to render the callout body as Markdown.
 * @returns the island markup.
 */
function renderContainer(
  token: { readonly info: string; readonly content: string; readonly meta: unknown },
  env: MarkdownEnv,
  md: MarkdownIt,
): string {
  const kind = token.info.toLowerCase()
  if (kind === REACT_ISLAND_KIND) return renderIslandMarkup(REACT_ISLAND_KIND, token.content)
  if (kind === MERMAID_ISLAND_KIND) {
    return renderIslandMarkup(MERMAID_ISLAND_KIND, JSON.stringify({ source: token.content.trim() }))
  }
  if (kind === MARKMAP_ISLAND_KIND) {
    return renderIslandMarkup(MARKMAP_ISLAND_KIND, JSON.stringify({ source: token.content.trim() }))
  }
  if (kind === DEMO_ISLAND_KIND) {
    const demoPath = token.content.trim()
    const description = (token.meta as { readonly title?: string } | undefined)?.title ?? ''
    const descriptionHtml = description === '' ? '' : md.render(description, env).trim()
    return renderIslandMarkup(DEMO_ISLAND_KIND, JSON.stringify({
      path: demoPath,
      description: descriptionHtml,
      labels: {
        loading: demoLabel('demo.loading', env.demoLabels?.loading ?? 'Loading demo…'),
        open: demoLabel('demo.open', env.demoLabels?.open ?? 'Open in sidebar'),
        openFailed: demoLabel('demo.openFailed', env.demoLabels?.openFailed ?? 'Could not open in the sidebar browser'),
        copy: demoLabel('demo.copy', env.demoLabels?.copy ?? 'Copy code'),
        copied: demoLabel('demo.copied', env.demoLabels?.copied ?? 'Copied'),
        viewSource: demoLabel('demo.viewSource', env.demoLabels?.viewSource ?? 'View source'),
        hideSource: demoLabel('demo.hideSource', env.demoLabels?.hideSource ?? 'Hide source'),
        collapse: demoLabel('demo.collapse', env.demoLabels?.collapse ?? 'Collapse code'),
        frameTitle: demoLabel('demo.frameTitle', env.demoLabels?.frameTitle ?? 'Interactive demo'),
      },
      request: env.request,
    }))
  }
  const authored = (token.meta as { readonly title?: string } | undefined)?.title ?? ''
  const title = authored === '' ? containerTitle(kind, env) : authored
  const inner = md.renderer.render(md.parse(token.content, env), md.options, env)
  return renderIslandMarkup(kind, JSON.stringify({ title, html: inner }))
}

/**
 * Register the `:::` block rule and its renderer.
 * @param md - the instance to configure.
 */
/** One source line's trimmed text, using the block state's line marks. */
function lineText(
  state: { readonly src: string; readonly bMarks: readonly number[]; readonly tShift: readonly number[]; readonly eMarks: readonly number[] },
  line: number,
): string {
  const start = (state.bMarks[line] ?? 0) + (state.tShift[line] ?? 0)
  const end = state.eMarks[line] ?? start
  return state.src.slice(start, end).trim()
}
export function applyContainers(md: MarkdownIt): void {
  md.block.ruler.before('fence', 'dsh_container', (state, startLine, endLine, silent) => {
    const opening = lineText(state, startLine)
    const open = OPEN_PATTERN.exec(opening)
    if (open === null) return false
    if (silent) return true
    const kind = (open[1] ?? '').toLowerCase()
    const title = (open[2] ?? '').trim()
    let nextLine = startLine + 1
    let closed = false
    let depth = 0
    for (; nextLine < endLine; nextLine += 1) {
      const line = lineText(state, nextLine)
      if (OPEN_PATTERN.test(line)) {
        depth += 1
        continue
      }
      if (!CLOSE_PATTERN.test(line)) continue
      if (depth === 0) {
        closed = true
        break
      }
      depth -= 1
    }
    const content = state.getLines(startLine + 1, nextLine, state.blkIndent, false)
    const token = state.push('dsh_container', 'div', 0)
    token.info = kind
    token.content = content
    token.meta = { title }
    token.map = [startLine, nextLine + (closed ? 1 : 0)]
    state.line = nextLine + (closed ? 1 : 0)
    return true
  }, { alt: ['paragraph', 'reference', 'blockquote', 'list'] })
  md.renderer.rules.dsh_container = (tokens, idx, _options, env) => {
    const token = tokens[idx]
    if (token === undefined) return ''
    return renderContainer(token, env as MarkdownEnv, md)
  }
}








