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
import { tasklist } from '@mdit/plugin-tasklist'
import cjkFriendly from 'markdown-it-cjk-friendly'
import type { MarkdownEnv } from './env.ts'
import { applyFenceRenderer } from './plugins/fence.ts'
import { applyContainers } from './plugins/containers.ts'
import { applyExternalLinks } from './plugins/link.ts'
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
  applyFenceRenderer(md)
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

