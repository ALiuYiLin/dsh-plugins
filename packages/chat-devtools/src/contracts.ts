/** Shared names and payload shapes for chat-devtools Host and Client. */

/** Slash command that starts a fixture playback. */
export const COMMAND_NAME = 'chat-dev'
/** Host route from which the Client reads the fixture payload. */
export const FIXTURE_ROUTE_PATH = '/chat-devtools/fixtures'
/** Default pause between two fixture rows while a playback is running. */
export const DEFAULT_DELAY_MS = 350

/** One Markdown fixture. */
export interface FixtureFile {
  /** Basename without the `.md` suffix, used on `/chat-dev <name>`. */
  readonly name: string
  /** Original file name including `.md`. */
  readonly file: string
  /** Raw Markdown contents; never transformed by the Host. */
  readonly markdown: string
}

/** Response body of the fixture route. */
export interface FixturesPayload {
  readonly fixtures: readonly FixtureFile[]
  readonly delayMs: number
}

/** Parsed form of `/chat-dev`'s raw input. */
export type FixtureSelection =
  | { readonly kind: 'all' }
  | { readonly kind: 'list' }
  | { readonly kind: 'stop' }
  | { readonly kind: 'names'; readonly names: readonly string[] }

/**
 * Parse `/chat-dev`'s free-form input.
 * @param rawInput - text after the command name, including separator whitespace.
 * @returns the requested playback mode.
 */
export function parseFixtureSelection(rawInput: string): FixtureSelection {
  const input = rawInput.trim()
  if (input === '' || input === 'all') return { kind: 'all' }
  if (input === 'list') return { kind: 'list' }
  if (input === 'stop') return { kind: 'stop' }
  return {
    kind: 'names',
    names: input.split(/[\s,]+/u).filter(part => part !== '').map(part => part.replace(/\.md$/iu, '')),
  }
}
