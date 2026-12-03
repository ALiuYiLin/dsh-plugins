/**
 * Open one file with the operating system's default application.
 *
 * On Windows the opener hands Explorer a file URI, exactly like a double-click:
 * Explorer owns the shell association, accepts a target with commas and equals
 * signs escaped, and exits 1 after delegating to the desktop process. macOS and
 * Linux use their shell openers. Outside a desktop host the request fails with
 * the platform error, which the demo card shows inline.
 */
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

/** The desktop shell surface used when the Host runs inside Electron. */
interface ElectronShell {
  openPath(path: string): Promise<string>
}

// Kept behind a Function so neither the bundler nor TypeScript resolves the
// Electron package outside the desktop runtime.
const importElectron = new Function('return import("electron")') as () => Promise<{ shell?: ElectronShell }>

/**
 * Read Electron's shell when the Host runs inside the desktop app.
 * @returns the shell, or undefined outside Electron.
 */
async function electronShell(): Promise<ElectronShell | undefined> {
  if (process.versions.electron === undefined) return undefined
  try {
    const loaded = await importElectron()
    return loaded.shell
  } catch {
    // A non-Electron host that still reports the version: use the platform opener.
    return undefined
  }
}

/**
 * Encode one Windows path as the target Explorer can receive intact.
 *
 * Explorer splits its own command line at commas and equals signs, so both are
 * escaped; percent-encoded non-ASCII is decoded back because Explorer rejects
 * it in a file URI.
 * @param windowsPath - absolute Windows path.
 * @returns the target for an open.
 */
function explorerTarget(windowsPath: string): string {
  const href = pathToFileURL(windowsPath, { windows: true }).href
  return href
    .replace(/(?:%[89A-F][0-9A-F])+/giu, escaped => decodeURIComponent(escaped))
    .replaceAll(',', '%2C')
    .replaceAll('=', '%3D')
}

/**
 * Hand one file to Explorer's association handler.
 * @param entry - absolute Windows path.
 * @returns a promise settling after Explorer delegated the request.
 */
async function openWindowsPath(entry: string): Promise<void> {
  // The Host may run with a sanitized PATH, so the shell executable is resolved
  // from the Windows directory rather than relying on a PATH lookup.
  const explorer = join(process.env.SystemRoot ?? process.env.windir ?? 'C:\\Windows', 'explorer.exe')
  await new Promise<void>((resolve, reject) => {
    const child = spawn(explorer, [explorerTarget(entry)], { stdio: 'ignore', windowsHide: true })
    child.once('error', reject)
    // Explorer exits 1 after delegating to the running desktop process.
    child.once('close', code => {
      if (code === 0 || code === 1) resolve()
      else reject(new Error(`explorer.exe exited with code ${String(code)}`))
    })
  })
}

/**
 * Start the default application for one file.
 * @param entry - absolute path to an existing file.
 * @returns a promise settling when the opener accepted the path, or with its error.
 */
export async function openWithDefaultApp(entry: string): Promise<void> {
  const shell = await electronShell()
  if (shell !== undefined) {
    const failure = await shell.openPath(entry)
    if (failure !== '') throw new Error(failure)
    return
  }
  if (process.platform === 'win32') {
    await openWindowsPath(entry)
    return
  }
  const command = process.platform === 'darwin' ? 'open' : 'xdg-open'
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, [entry], { detached: true, stdio: 'ignore' })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve()
    })
  })
}
