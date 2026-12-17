/** Read Markdown fixtures from the package's `fixtures/` directory. */
import { readFile, readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import type { FixtureFile, FixtureSelection } from './contracts.ts'

/** Package fixture directory, resolved beside both `src/` and `lib/`. */
export const DEFAULT_FIXTURES_DIR = fileURLToPath(new URL('../fixtures', import.meta.url))

/**
 * Load all `.md` fixture files in natural filename order.
 * @param directory - directory containing fixture Markdown files.
 * @returns raw fixtures; file contents are never modified.
 */
export async function loadFixtures(directory: string = DEFAULT_FIXTURES_DIR): Promise<FixtureFile[]> {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = entries
    .filter(entry => entry.isFile() && /\.md$/iu.test(entry.name))
    .map(entry => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
  return await Promise.all(files.map(async file => ({
    name: file.replace(/\.md$/iu, ''),
    file,
    markdown: await readFile(join(directory, file), 'utf8'),
  })))
}

/**
 * Resolve a parsed selection against the loaded fixtures.
 * @param fixtures - all loaded fixtures.
 * @param selection - parsed command input.
 * @returns matching fixtures; names keep the original file order.
 */
export function selectFixtures(
  fixtures: readonly FixtureFile[],
  selection: Exclude<FixtureSelection, { readonly kind: 'list' } | { readonly kind: 'stop' }>,
): FixtureFile[] {
  if (selection.kind === 'all') return [...fixtures]
  const wanted = new Set(selection.names)
  return fixtures.filter(fixture => wanted.has(fixture.name) || wanted.has(fixture.file))
}
