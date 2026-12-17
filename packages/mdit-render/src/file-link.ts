/**
 * Local Markdown link parsing for Chat's file opener.
 *
 * Ported from the built-in renderer's `file-link.ts`: explicit relative,
 * rooted, and Windows-drive paths win over URL parsing; fragments carry
 * `#L24`/`#L24-L30` and colon suffixes carry `:24`/`:24-30`/`:24:5`.
 */

/**
 * Recognize a relative, rooted, or absolute Windows path before URL parsing.
 * @param value - decoded destination.
 * @returns whether a filesystem prefix makes the destination unambiguous.
 */
export function isExplicitFilePath(value: string): boolean {
  return /^(?:[\\/]|\.{1,2}[\\/]|[a-z]:[\\/])/iu.test(value)
}

/**
 * Decode a file destination with a fragment, line range, or line/column suffix.
 * @param value - parsed Markdown link destination.
 * @returns a local path and optional first line, or undefined for URLs,
 * fragment-only links, queries, malformed escapes, or control characters.
 */
export function parseFileLink(value: string): { path: string; line?: number } | undefined {
  const hash = value.indexOf('#')
  const destination = hash < 0 ? value : value.slice(0, hash)
  if (destination.includes('?')) return undefined
  let path: string
  try {
    path = decodeURIComponent(destination)
  } catch {
    // Malformed percent escapes cannot identify a file unambiguously.
    return undefined
  }
  if (path.length === 0 || /[\u0000-\u001f\u007f]/u.test(path)) return undefined
  if (!isExplicitFilePath(path) && URL.canParse(path)) return undefined
  const suffix = hash < 0 ? /:(\d+)(?::\d+|-(\d+))?$/u.exec(destination) : null
  if (suffix !== null) path = path.slice(0, -suffix[0].length)
  if (path.length === 0) return undefined
  const match = suffix ?? (hash < 0 ? null : /^L(\d+)(?:-L(\d+))?$/u.exec(value.slice(hash + 1)))
  if (match === null) return { path }
  const line = Number(match[1])
  const end = match[2] === undefined ? line : Number(match[2])
  if (!Number.isSafeInteger(line) || !Number.isSafeInteger(end) || line < 1 || end < line) return { path }
  return { path, line }
}
