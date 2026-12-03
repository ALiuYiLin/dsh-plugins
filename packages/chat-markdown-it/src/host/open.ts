/**
 * Open one file with the operating system's default application.
 *
 * The Host runs beside the user's desktop, so the platform opener is the same
 * one a file manager would use: `explorer.exe` on Windows, `open` on macOS, and
 * `xdg-open` elsewhere. The child is detached and unref'd: the response only
 * reports that the opener started, never that an application finished.
 */
import { spawn } from 'node:child_process'

/** Platform command that hands a path to the default application. */
function openerCommand(): string {
  if (process.platform === 'win32') return 'explorer.exe'
  if (process.platform === 'darwin') return 'open'
  return 'xdg-open'
}

/**
 * Start the default application for one file.
 * @param entry - absolute path to an existing file.
 * @returns a promise settling when the opener process started, or with its error.
 */
export function openWithDefaultApp(entry: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(openerCommand(), [entry], { detached: true, stdio: 'ignore', windowsHide: true })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve()
    })
  })
}
