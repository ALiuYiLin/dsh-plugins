/**
 * Open one file with the operating system's default application.
 *
 * The Host runs beside the user's desktop, so the platform opener is the same
 * one a file manager would use: `explorer.exe` on Windows, `open` on macOS, and
 * `xdg-open` elsewhere. The child is detached and unref'd: the response only
 * reports that the opener started, never that an application finished.
 */
import { spawn } from 'node:child_process'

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
 * @returns a promise settling when the opener process started, or with its error.
 */
export function openWithDefaultApp(entry: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const { command, args } = openerInvocation(entry)
    const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve()
    })
  })
}
