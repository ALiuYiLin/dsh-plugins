/** Provision bundled demo sites into the profile demo root for :::demo tests. */
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

/** Bundled static sites read by chat-devtools' demo fixtures. */
export const BUNDLED_DEMO_FIXTURES_DIR = fileURLToPath(new URL('../demo-fixtures', import.meta.url))
/** Workspace directory chat-devtools owns below the profile demo root. */
export const BUILTIN_DEMO_WORKSPACE = 'chat-devtools'
/** Marker identifying directories created by this plugin. */
export const BUILTIN_DEMO_MARKER = '.chat-devtools-fixture'
const MARKER_TEXT = 'dsh-chat-devtools built-in demo fixture\n'

/** Outcome of copying bundled demo sites into a profile. */
export interface DemoProvisionResult {
  /** Demo ids refreshed from the package. */
  readonly provisioned: readonly string[]
  /** Reserved ids whose existing directory is not owned by chat-devtools. */
  readonly conflicts: readonly string[]
}

/**
 * Copy bundled demo sites into `<profileDir>/demo/chat-devtools/<id>/`.
 *
 * Package-owned directories are marker files and are refreshed on every run.
 * A non-empty directory without the marker is never overwritten and is
 * reported as a conflict so custom demos are safe.
 * @param profileDir - profile root directory (not a file URL).
 * @param sourceDir - bundled demo fixture root.
 * @returns provisioned ids and any id conflicts.
 */
export async function provisionDemoFixtures(
  profileDir: string,
  sourceDir: string = BUNDLED_DEMO_FIXTURES_DIR,
): Promise<DemoProvisionResult> {
  const entries = await readdir(sourceDir, { withFileTypes: true })
  const ids = entries
    .filter(entry => entry.isDirectory() && entry.name.startsWith('d-'))
    .map(entry => entry.name)
    .sort()
  const provisioned: string[] = []
  const conflicts: string[] = []
  for (const id of ids) {
    const sourceDist = join(sourceDir, id, 'dist')
    const target = join(profileDir, 'demo', BUILTIN_DEMO_WORKSPACE, id)
    const marker = join(target, BUILTIN_DEMO_MARKER)
    let targetExists = false
    try {
      targetExists = (await stat(target)).isDirectory()
    } catch {
      targetExists = false
    }
    if (targetExists) {
      let owned = false
      try {
        await readFile(marker, 'utf8')
        owned = true
      } catch {
        owned = false
      }
      if (!owned) {
        const children = await readdir(target).catch(() => [])
        if (children.length > 0) {
          conflicts.push(id)
          continue
        }
      }
    }
    try {
      await stat(join(sourceDist, 'index.html'))
    } catch {
      // A malformed package fixture is not a profile conflict; skip it.
      continue
    }
    await mkdir(target, { recursive: true })
    await rm(join(target, 'dist'), { recursive: true, force: true })
    await cp(sourceDist, join(target, 'dist'), { recursive: true })
    await writeFile(marker, MARKER_TEXT, 'utf8')
    provisioned.push(id)
  }
  return { provisioned, conflicts }
}
