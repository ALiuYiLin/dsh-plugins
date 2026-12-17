/**
 * Workspace path helpers for local Markdown destinations.
 *
 * Ported from the built-in renderer's `dsh-util-workspace-path`: relative image
 * paths resolve against the workspace root, and absolute paths become URLs of
 * the authenticated file route (`api/file?path=...`).
 */

/**
 * Whether a path uses a Windows drive or UNC prefix.
 * @param value - path to classify.
 * @returns whether the path is Windows-style.
 */
function isWindowsStylePath(value: string): boolean {
  return /^[A-Za-z]:[/\\]/u.test(value) || value.startsWith('\\\\')
}

/**
 * Whether a path is absolute in either spelling the Host accepts.
 * @param path - path to classify.
 * @returns whether the path is absolute.
 */
export function isAbsoluteWorkspacePath(path: string): boolean {
  return path.startsWith('/') || isWindowsStylePath(path)
}

/**
 * Resolve a workspace-relative path against the workspace root.
 * @param cwd - session workspace root, when known.
 * @param path - absolute or workspace-relative path.
 * @returns an absolute path when a root is available, otherwise the original path.
 */
export function resolveWorkspacePath(cwd: string | undefined, path: string): string {
  if (isAbsoluteWorkspacePath(path)) return path
  if (cwd === undefined || cwd === '') return path
  const separator = isWindowsStylePath(cwd) && cwd.includes('\\') ? '\\' : '/'
  const base = cwd.replace(/[/\\]+$/u, '')
  const relative = path.replace(/^(?:\.?[/\\])+/u, '')
  return `${base}${separator}${relative}`
}

/**
 * Address a decoded absolute file path through the authenticated file route.
 * @param base - application base URI (`http(s)` or `dsh-app://app/`).
 * @param path - absolute native path; escapes must already be decoded.
 * @returns the file URL, or undefined for unsupported transports or paths.
 */
export function fileMediaUrl(base: string, path: string): string | undefined {
  if ((!/^https?:/u.test(base) && !base.startsWith('dsh-app://app/'))
    || !isAbsoluteWorkspacePath(path)
    || /^[/\\]{2}/u.test(path)
    || /[\u0000-\u001f\u007f]/u.test(path)) return undefined
  return new URL(`api/file?path=${encodeURIComponent(path)}`, base).href
}
