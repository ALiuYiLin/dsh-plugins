/**
 * Image rendering: local destinations resolve through the same authenticated
 * file route the built-in renderer uses, so a reply that points at an image in
 * the workspace shows the image instead of a broken relative URL.
 */
import type MarkdownIt from 'markdown-it'
import type { MarkdownEnv } from '../env.ts'
import { fileMediaUrl, resolveWorkspacePath } from '../workspace-url.ts'

/** Scheme-qualified or protocol-relative destination; not a local path. */
const REMOTE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/iu

/**
 * Resolve one authored image destination to a displayable URL.
 * @param value - Markdown image `src`.
 * @param cwd - workspace root, when known.
 * @param base - document base URI; absent outside a browser.
 * @returns the file URL for a local image, or undefined to leave the source.
 */
export function localImageUrl(value: string, cwd: string | undefined, base: string | undefined): string | undefined {
  if (base === undefined) return undefined
  let decoded: string
  try {
    decoded = decodeURIComponent(value)
  } catch {
    // Malformed escapes cannot identify a file.
    return undefined
  }
  const path = decoded.split(/[?#]/u)[0] ?? ''
  // A Windows drive looks like a URL scheme; it is still a local path.
  if (path === '' || (REMOTE.test(path) && !/^[A-Za-z]:[/\\\\]/u.test(path))) return undefined
  return fileMediaUrl(base, resolveWorkspacePath(cwd, path))
}

/**
 * Install the image rule that rewrites local destinations.
 * @param md - the instance to configure.
 */
export function applyImages(md: MarkdownIt): void {
  const defaultRender = md.renderer.rules.image
  md.renderer.rules.image = (tokens, idx, options, env, self) => {
    const token = tokens[idx]
    const src = token?.attrGet('src') ?? null
    if (token !== undefined && src !== null) {
      const base = typeof document === 'undefined' ? undefined : document.baseURI
      const url = localImageUrl(src, (env as MarkdownEnv).cwd, base)
      if (url !== undefined) {
        token.attrSet('src', url)
        token.attrSet('data-dsh-local-image', '')
        if (src.toLowerCase().split(/[?#]/u)[0]?.endsWith('.svg') === true) token.attrSet('data-dsh-image-kind', 'svg')
      }
      token.attrSet('loading', 'lazy')
    }
    return defaultRender
      ? defaultRender(tokens, idx, options, env, self)
      : self.renderToken(tokens, idx, options)
  }
}


