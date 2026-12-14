/**
 * The shared markdown-it pipeline.
 *
 * GFM from markdown-it itself (tables, strikethrough, linkified destinations),
 * CJK-friendly emphasis, task lists, footnotes, table keyboard access,
 * external-link tagging, and fenced code rendered through the single fence
 * builder with Shiki highlighting.
 */
import MarkdownIt from 'markdown-it'
import { footnote } from '@mdit/plugin-footnote'
import { katex } from '@mdit/plugin-katex'
import { tasklist } from '@mdit/plugin-tasklist'
import cjkFriendly from 'markdown-it-cjk-friendly'
import type { MarkdownEnv } from './env.ts'
import { applyFenceRenderer } from './plugins/fence.ts'
import { applyContainers } from './plugins/containers.ts'
import { applyExternalLinks } from './plugins/link.ts'
import { applyImages } from './plugins/image.ts'
import { applyTableTabindex } from './plugins/table.ts'

/**
 * Build the pipeline shared by the settled render and the streaming renderer.
 * @returns the configured instance.
 */
function createMarkdown(): MarkdownIt {
  const md = new MarkdownIt({ html: false, linkify: true, breaks: false, typographer: false })
  md.use(cjkFriendly)
  md.use(tasklist, { disabled: true, label: false })
  md.use(footnote)
  applyContainers(md)
  applyTableTabindex(md)
  applyExternalLinks(md)
  applyImages(md)
  // Fences are code. KaTeX still owns `$...$` and `$$...$$`; `mathFence` stays
  // off so a fence tagged `math` goes through the ordinary code-block renderer.
  applyFenceRenderer(md)
  md.use(katex, {
    mathFence: false,
    // Untrusted transcript math: no \href/\html, and a bad formula becomes
    // visible error text instead of throwing through the row.
    trust: false,
    strict: 'ignore',
    throwOnError: false,
  })
  return md
}

/** The one parser for the whole bundle. */
export const markdown = createMarkdown()

/**
 * Render a complete Markdown document.
 * @param source - Markdown source recorded in the Session log.
 * @param env - render context, such as the localized code-block chrome.
 * @returns the HTML of one Markdown document.
 */
export function renderMarkdown(source: string, env: MarkdownEnv = {}): string {
  return markdown.render(source, { ...env })
}


