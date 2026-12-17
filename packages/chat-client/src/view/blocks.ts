/** One assistant row split into the portions the Chat flow asks for. */
import type { AssistantBlock } from '../contracts.ts'

/** The `groupPart` value the Chat flow uses for a reasoning-only occurrence. */
const REASONING_PART = 'reasoning'

/** Kinds this renderer draws in the response portion; tool heads belong to their own Chat rows. */
const RESPONSE_KINDS: ReadonlySet<AssistantBlock['kind']> = new Set(['text', 'image', 'other'])

/** A reasoning block of one assistant node. */
export type ReasoningBlock = Extract<AssistantBlock, { kind: 'reasoning' }>

/** The blocks one occurrence of the assistant row renders. */
export interface SelectedBlocks {
  readonly reasoning: readonly ReasoningBlock[]
  readonly response: readonly AssistantBlock[]
}

/**
 * Select the blocks for one occurrence of the assistant row.
 *
 * The Chat flow may render the same node twice when a folded Turn separates
 * its reasoning from its reply, so a renderer that ignored `groupPart` would
 * draw the reasoning twice.
 * @param blocks - blocks of the assistant node.
 * @param groupPart - `'reasoning'` for the think-only occurrence, `'response'`
 * for the reply occurrence, `undefined` for one unsplit occurrence.
 * @returns the reasoning blocks and the response blocks to render.
 */
export function selectBlocks(
  blocks: readonly AssistantBlock[],
  groupPart: string | undefined,
): SelectedBlocks {
  const reasoning = groupPart === 'response'
    ? []
    : blocks.filter((block): block is ReasoningBlock => block.kind === 'reasoning')
  const response = groupPart === REASONING_PART
    ? []
    : blocks.filter(block => RESPONSE_KINDS.has(block.kind))
  return { reasoning, response }
}

/** Maximum summary length before the collapsed reasoning preview is cut. */
const SUMMARY_LIMIT = 100

/**
 * Build the collapsed one-line preview of a reasoning block.
 * @param text - raw reasoning Markdown.
 * @returns the first non-empty line without block markers or emphasis markers,
 * cut to {@link SUMMARY_LIMIT} characters; empty when the block has no line yet.
 */
export function summarizeReasoning(text: string): string {
  for (const line of text.split(/\r?\n/u)) {
    const cleaned = line
      .replace(/^\s*(?:[>#*+-]+\s*)+/u, '')
      .replace(/[*_`]/gu, '')
      .trim()
    if (cleaned === '') continue
    return cleaned.length > SUMMARY_LIMIT ? `${cleaned.slice(0, SUMMARY_LIMIT)}…` : cleaned
  }
  return ''
}
