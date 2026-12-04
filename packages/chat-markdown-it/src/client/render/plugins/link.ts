/**
 * Link rendering: absolute HTTP(S) links open beside the application; local
 * file destinations become Chat file links with an optional line, so the row's
 * click handler can hand them to the owner's `openFile`.
 */
import type MarkdownIt from 'markdown-it'
import { parseFileLink } from '../file-link.ts'

/** Absolute HTTP(S) destination. */
const EXTERNAL = /^https?:\/\//iu

/**
 * Install the link rule that tags external and file destinations.
 * @param md - the instance to configure.
 */
export function applyExternalLinks(md: MarkdownIt): void {
  const defaultOpen = md.renderer.rules.link_open
  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    const token = tokens[idx]
    const href = token?.attrGet('href') ?? ''
    if (token !== undefined) {
      if (EXTERNAL.test(href)) {
        if (token.attrIndex('target') < 0) token.attrSet('target', '_blank')
        if (token.attrIndex('rel') < 0) token.attrSet('rel', 'noreferrer noopener')
      } else {
        const file = parseFileLink(href)
        if (file !== undefined) {
          token.attrSet('data-dsh-file-link', encodeURIComponent(file.path))
          if (file.line !== undefined) token.attrSet('data-dsh-file-line', String(file.line))
          token.attrSet('title', file.path)
          token.attrJoin('class', 'dsh-mdit-file-link')
        }
      }
    }
    return defaultOpen
      ? defaultOpen(tokens, idx, options, env, self)
      : self.renderToken(tokens, idx, options)
  }
}
