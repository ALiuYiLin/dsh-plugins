/**
 * Link rendering: absolute HTTP(S) links open beside the application, and a
 * relative destination never navigates the page away.
 */
import type MarkdownIt from 'markdown-it'

/** Absolute HTTP(S) destination. */
const EXTERNAL = /^https?:\/\//iu

/**
 * Install the link rule that tags external destinations.
 * @param md - the instance to configure.
 */
export function applyExternalLinks(md: MarkdownIt): void {
  const defaultOpen = md.renderer.rules.link_open
  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    const token = tokens[idx]
    if (token !== undefined && EXTERNAL.test(token.attrGet('href') ?? '')) {
      if (token.attrIndex('target') < 0) token.attrSet('target', '_blank')
      if (token.attrIndex('rel') < 0) token.attrSet('rel', 'noreferrer noopener')
    }
    return defaultOpen
      ? defaultOpen(tokens, idx, options, env, self)
      : self.renderToken(tokens, idx, options)
  }
}
