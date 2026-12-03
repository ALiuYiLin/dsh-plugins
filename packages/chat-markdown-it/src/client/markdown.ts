/** The markdown-it instance every assistant block renders through. */
import MarkdownIt from 'markdown-it'

/**
 * One parser for the whole bundle. Raw HTML stays escaped, so an assistant
 * reply cannot inject markup; markdown-it's default link validation also
 * drops `javascript:`, `vbscript:`, and `data:` destinations.
 */
export const markdown = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: false,
  typographer: false,
})

/**
 * Render untrusted assistant Markdown to HTML.
 * @param source - Markdown text recorded in the Session log.
 * @returns the HTML of one Markdown document.
 */
export function renderMarkdown(source: string): string {
  return markdown.render(source)
}
