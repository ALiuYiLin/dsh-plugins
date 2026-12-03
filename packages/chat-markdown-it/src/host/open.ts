/**
 * Open one file with the operating system's default application.
 *
 * In the desktop app the Host runs inside Electron, so `shell.openPath` is the
 * reliable path: it uses the same association handler as a double-click and
 * reports an error string for an unassociated file type. In a plain `dsh web`
 * host the platform opener is the fallback: `cmd /c start` on Windows, `open`
 * on macOS, and `xdg-open` elsewhere. The child is detached and unref'd: the
 * response only reports that the opener started.
 */
import { spawn } from 'node:child_process'

/** The Electron shell surface used here. */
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

/** One spawn invocation for the platform default opener. */
function openerInvocation(entry: string): { command: string; args: string[] } {
  if (process.platform === 'win32') {
    // `start` runs the shell's association handler, which shows the system
    // "choose an app" dialog when the file type has no association.
    return { command: 'cmd.exe', args: ['/d', '/s', '/c', `start "" "${entry}"`] }
  }
  if (process.platform === 'darwin') return { command: 'open', args: [entry] }
  return { command: 'xdg-open', args: [entry] }
}

/**
 * Start the default application for one file.
 * @param entry - absolute path to an existing file.
 * @returns a promise settling when the opener started, or with its error.
 */
export async function openWithDefaultApp(entry: string): Promise<void> {
  const shell = await electronShell()
  if (shell !== undefined) {
    const failure = await shell.openPath(entry)
    if (failure !== '') throw new Error(failure)
    return
  }
  await new Promise<void>((resolve, reject) => {
    const { command, args } = openerInvocation(entry)
    const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve()
    })
  })
}
