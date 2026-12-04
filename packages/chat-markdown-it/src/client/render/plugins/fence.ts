/**
 * Fenced-code rendering: one HTML builder for the settled render and the
 * streaming path, plus the markdown-it rule that uses it.
 *
 * The wrapper markup follows VitePress's code block: a `language-<lang>`
 * container with a copy button, a language label, and the `<pre>` body. The
 * body is Shiki output when the language is bundled, otherwise escaped text.
 * A `jsx` fence renders an island instead: the author body is kept as base64
 * for the Client half to compile and mount as a React component.
 */
import type MarkdownIt from 'markdown-it'
import { escapeHtml } from '../escape.ts'
import { highlightFence } from '../highlight.ts'
import { MARKMAP_ISLAND_KIND, MERMAID_ISLAND_KIND, REACT_ISLAND_KIND, renderIslandMarkup } from '../island-markup.ts'
import type { MarkdownEnv } from '../env.ts'

/** Localized copy-button chrome. */
export interface FenceLabels {
  readonly copy: string
  readonly copied: string
}

/** Copy-button chrome used when the caller supplies none. */
export const DEFAULT_FENCE_LABELS: FenceLabels = { copy: 'Copy code', copied: 'Copied' }

/** Chrome toggles for a fence wrapper. */
export interface FenceOptions {
  /** Render the copy button; defaults to true. */
  readonly copy?: boolean
}

/** Characters allowed in a fence language's class and label. */
const LANG_PATTERN = /^[a-z0-9_+-]+$/u

/** Fence language whose body the Client half compiles into a React component. */
const ISLAND_LANG = 'jsx'

/**
 * Read the fence's language word.
 * @param info - the fence info string as authored.
 * @returns the lowercased first word, or '' when the fence has no language.
 */
export function fenceLang(info: string): string {
  const trimmed = info.trim()
  const word = trimmed === '' ? '' : (trimmed.split(/\s+/u)[0] ?? '').toLowerCase()
  return LANG_PATTERN.test(word) ? word : ''
}

/**
 * Read the copy-button labels from a render `env`.
 * @param env - markdown-it's env value.
 * @returns labels supplied by the caller, or the defaults.
 */
export function fenceLabels(env: unknown): FenceLabels {
  const source = env as MarkdownEnv | undefined
  return {
    copy: source?.copyLabel ?? DEFAULT_FENCE_LABELS.copy,
    copied: source?.copiedLabel ?? DEFAULT_FENCE_LABELS.copied,
  }
}

/**
 * Render one fenced block, highlighted when possible.
 *
 * This is the single fence HTML entry point: `applyFenceRenderer` calls it for
 * a complete fence, and the streaming renderer calls it for an open fence, so
 * the two paths produce identical markup for the same body.
 * @param code - fence body, without the closing delimiter line.
 * @param lang - sanitized language word from {@link fenceLang}.
 * @param labels - localized copy-button chrome.
 * @param options - chrome toggles for callers that supply their own toolbar.
 * @returns the wrapper markup for one fenced block.
 */
export function renderFenceHtml(code: string, lang: string, labels: FenceLabels, options: FenceOptions = {}): string {
  if (lang === ISLAND_LANG) return renderIslandMarkup(REACT_ISLAND_KIND, code)
  // Trailing whitespace differs between the streaming tail and a full parse;
  // the diagram source has no meaningful outer whitespace, so normalize it.
  if (lang === 'mermaid') return renderIslandMarkup(MERMAID_ISLAND_KIND, JSON.stringify({ source: code.trim() }))
  if (lang === 'markmap') return renderIslandMarkup(MARKMAP_ISLAND_KIND, JSON.stringify({ source: code.trim() }))
  const highlighted = highlightFence(code, lang)
  const body = highlighted ?? `<pre class="shiki-plain"><code>${escapeHtml(code)}</code></pre>`
  const name = lang === '' ? 'text' : lang
  const label = name.replace(/_/gu, ' ')
  const copyButton = options.copy === false
    ? ''
    : `<button class="copy" type="button" title="${escapeHtml(labels.copy)}"`
      + ` data-copied="${escapeHtml(labels.copied)}" data-dsh-mdit-copy></button>`
  return `<div class="language-${name}">` + copyButton
    + `<span class="lang">${escapeHtml(label)}</span>`
    + `${body}</div>\n`
}

/**
 * Install the fence renderer on a markdown-it instance.
 * @param md - the instance to configure.
 */
export function applyFenceRenderer(md: MarkdownIt): void {
  md.renderer.rules.fence = (tokens, idx, _options, env) => {
    const token = tokens[idx]
    if (token === undefined) return ''
    return renderFenceHtml(token.content, fenceLang(token.info ?? ''), fenceLabels(env))
  }
}




