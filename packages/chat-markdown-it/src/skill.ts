/**
 * Ship the `chat-markdown` skill with the bundle.
 *
 * The renderer itself is client-side, so the model only learns about the
 * supported Markdown extensions from this skill. Registering it on the Host
 * half means installing the bundle is enough: every session's skill catalog
 * gains the capability note without a local skill directory.
 */
import { readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Skill body and frontmatter shipped beside the Host bundle. */
const SKILL_FILE = new URL('../skills/chat-markdown/SKILL.md', import.meta.url)

/** Frontmatter block at the start of a Markdown skill file. */
const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/

/** Invocation controls shared with the skill registry. */
interface SkillInvocation {
  readonly modelInvocable: boolean
  readonly userInvocable: boolean
}

/** Resource base for a skill whose body lives beside a directory. */
interface SkillResourceBase {
  readonly kind: 'directory'
  readonly path: string
}

/** Runtime skill registration accepted by the skill registry. */
export interface ChatMarkdownSkill {
  readonly name: string
  readonly description: string
  readonly whenToUse?: string
  readonly content: string
  readonly source: string
  readonly provider?: string
  readonly path?: string
  readonly metadata?: Readonly<Record<string, unknown>>
  readonly resourceBase?: SkillResourceBase
  readonly invocation?: SkillInvocation
}

/** The slice of the skill registry this bundle uses. */
interface SkillsService {
  register(skill: ChatMarkdownSkill): () => void
}

/** Host context subset needed to register the skill. */
export interface SkillHostContext {
  get(name: string): unknown
  effect(callback: () => (() => void) | void): () => void
  logger?: { warn(message: string): void }
}

/**
 * Read a one-line YAML field from a skill frontmatter block.
 * Values this bundle ships are quoted strings; the parser accepts either quote
 * style and leaves unquoted scalars as-is.
 */
function readField(frontmatter: string, key: string): string | undefined {
  const match = new RegExp(`^${key}:\\s*(.*)$`, 'mu').exec(frontmatter)
  if (match === null) return undefined
  let value = (match[1] ?? '').trim()
  if (value.length >= 2) {
    const first = value[0]
    const last = value[value.length - 1]
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      value = value.slice(1, -1)
    }
  }
  return value === '' ? undefined : value
}

/** Split a skill file into frontmatter fields and the instruction body. */
function parseSkillFile(raw: string): { name: string; description: string; whenToUse?: string; content: string } {
  const match = FRONTMATTER.exec(raw)
  if (match === null) throw new Error('skill file is missing frontmatter')
  const frontmatter = match[1] ?? ''
  const name = readField(frontmatter, 'name')
  const description = readField(frontmatter, 'description')
  if (name === undefined || description === undefined) {
    throw new Error('skill frontmatter must contain name and description')
  }
  const whenToUse = readField(frontmatter, 'whenToUse')
  return {
    name,
    description,
    ...(whenToUse === undefined ? {} : { whenToUse }),
    content: raw.slice(match[0].length).trim(),
  }
}

/**
 * Register the shipped `chat-markdown` skill when the profile has a skill
 * registry. A profile without skills still gets the renderer; the skill is the
 * only optional part.
 * @param ctx - Host context.
 */
export function registerChatMarkdownSkill(ctx: SkillHostContext): void {
  const skills = ctx.get('skills') as SkillsService | undefined
  if (skills === undefined) return

  let skill: ChatMarkdownSkill
  try {
    const file = fileURLToPath(SKILL_FILE)
    const parsed = parseSkillFile(readFileSync(file, 'utf8'))
    skill = {
      ...parsed,
      source: 'bundled',
      provider: 'chat-markdown-it',
      path: file,
      resourceBase: { kind: 'directory', path: dirname(file) },
      metadata: { version: '1.0.0' },
      invocation: { modelInvocable: true, userInvocable: true },
    }
  } catch (error) {
    ctx.logger?.warn(`chat-markdown skill unavailable: ${error instanceof Error ? error.message : String(error)}`)
    return
  }

  try {
    ctx.effect(() => skills.register(skill))
  } catch (error) {
    ctx.logger?.warn(`chat-markdown skill registration failed: ${error instanceof Error ? error.message : String(error)}`)
  }
}
