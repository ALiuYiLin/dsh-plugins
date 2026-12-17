/** Table accessibility: a horizontally scrolling table must be keyboard reachable. */
import type MarkdownIt from 'markdown-it'

/**
 * Install the table rule that makes every table focusable.
 * @param md - the instance to configure.
 */
export function applyTableTabindex(md: MarkdownIt): void {
  const defaultOpen = md.renderer.rules.table_open
  md.renderer.rules.table_open = (tokens, idx, options, env, self) => {
    const token = tokens[idx]
    if (token !== undefined && token.attrIndex('tabindex') < 0) token.attrSet('tabindex', '0')
    return defaultOpen
      ? defaultOpen(tokens, idx, options, env, self)
      : self.renderToken(tokens, idx, options)
  }
}
