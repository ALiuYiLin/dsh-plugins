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
        if (file !== undefined && token !== undefined) {
          // A button, not an anchor: the row's HTML is unmanaged, and a button
          // matches Chat's own file link (no navigation, no anchor interception).
          token.tag = 'button'
          token.attrSet('type', 'button')
          token.attrSet('data-dsh-file-link', encodeURIComponent(file.path))
          if (file.line !== undefined) token.attrSet('data-dsh-file-line', String(file.line))
          token.attrSet('title', file.path)
          token.attrSet('class', 'dsh-mdit-file-link')
          token.attrs = token.attrs?.filter(([name]) => name !== 'href') ?? null
          // The matching close token renders `</a>` by default; retag it.
          let depth = 1
          for (let next = idx + 1; next < tokens.length; next += 1) {
            const candidate = tokens[next]
            if (candidate?.type === 'link_open') depth += 1
            else if (candidate?.type === 'link_close') {
              depth -= 1
              if (depth === 0) {
                candidate.tag = 'button'
                break
              }
            }
          }
        }
      }
    }
    return defaultOpen
      ? defaultOpen(tokens, idx, options, env, self)
      : self.renderToken(tokens, idx, options)
  }
}
