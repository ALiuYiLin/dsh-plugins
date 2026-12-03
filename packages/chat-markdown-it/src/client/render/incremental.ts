/**
 * Incremental block-level Markdown rendering for an append-only stream.
 *
 * Re-rendering the whole accumulated document on every streaming chunk is
 * quadratic in the final reply length. Block parsing is line based, so appended
 * text can reshape only the parse frontier: every top-level block except the
 * trailing {@link UNSTABLE_TAIL_BLOCKS} blocks is final. This renderer freezes
 * those blocks' HTML, keeps only the source tail in the fresh parse, and
 * returns every frozen block as the same object so React reuses it.
 *
 * A trailing unclosed fence cannot freeze as a block, so its completed lines
 * are escaped once and only the growing line is re-escaped on each update.
 *
 * Known deviation, shared with any prefix-freeze scheme: reference-style links
 * and footnotes resolve document-wide, so a reference whose definition sits on
 * the other side of the freeze boundary renders literally until the settled
 * render replaces this output.
 */
import { markdown } from './markdown.ts'

/** One rendered top-level block; `key` is its absolute source start offset. */
export interface RenderedBlock {
  readonly key: number
  readonly html: string
}

/** One render frame: the whole document as ordered blocks. */
export interface IncrementalFrame {
  readonly blocks: readonly RenderedBlock[]
  /** Bumped when non-append input discarded the frozen prefix. */
  readonly generation: number
}

/** Trailing blocks kept unstable; appended text reshapes at most the last one. */
const UNSTABLE_TAIL_BLOCKS = 2

/** markdown-it's default fence language class prefix; the shared instance keeps the default. */
const LANG_PREFIX = 'language-'

const HTML_ESCAPE_TEST = /[&<>"]/u
const HTML_ESCAPE_REPLACE = /[&<>"]/gu
const HTML_REPLACEMENTS: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
}

/** One markdown-it token, derived from the shared instance so no type import is needed. */
type Token = ReturnType<typeof markdown.parse>[number]

/** One top-level block with its absolute source placement. */
interface BlockPlacement {
  readonly tokens: readonly Token[]
  /** Stable render key: absolute character offset of the block's first line. */
  readonly key: number
  /** Absolute character offset of the block's start, or -1 when the parser omitted positions. */
  readonly start: number
}

/** State of one trailing fence that stays open across updates. */
interface OpenFenceState {
  readonly marker: '`' | '~'
  readonly markerLength: number
  /** Absolute offset where the fence body starts. */
  readonly contentStart: number
  /** The fence's opening HTML, up to and including `<code …>`. */
  readonly openingHtml: string
  readonly blockKey: number
  /** Escaped HTML of the already completed body lines. */
  escaped: string
  /** Body length whose escape is already in {@link escaped}. */
  committedLength: number
}

/**
 * Escape text exactly as markdown-it's renderer does.
 * @param text - raw source text.
 * @returns the text with the four escaped HTML characters replaced.
 */
function escapeHtml(text: string): string {
  return HTML_ESCAPE_TEST.test(text)
    ? text.replace(HTML_ESCAPE_REPLACE, char => HTML_REPLACEMENTS[char] ?? char)
    : text
}

/**
 * Return each line's start offset, including a final empty line after a
 * trailing newline.
 * @param text - source text.
 * @returns the offset of every line start.
 */
function lineStarts(text: string): number[] {
  const starts = [0]
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === '\n') starts.push(index + 1)
  }
  return starts
}

/**
 * Split a token stream into top-level blocks.
 * @param tokens - tokens of one parse.
 * @returns one token slice per top-level block.
 */
function splitTopLevelBlocks(tokens: readonly Token[]): Token[][] {
  const blocks: Token[][] = []
  let current: Token[] = []
  for (const token of tokens) {
    current.push(token)
    if (token.level !== 0) continue
    // A top-level open token keeps its block; any other level-0 token closes it.
    if (token.nesting === 1) continue
    blocks.push(current)
    current = []
  }
  if (current.length > 0) blocks.push(current)
  return blocks
}

/**
 * Place parsed blocks at their absolute source offsets.
 * @param blocks - top-level token slices.
 * @param base - absolute offset the parsed slice starts at.
 * @param starts - line start offsets of the parsed slice.
 * @returns the blocks with stable keys.
 */
function placeBlocks(blocks: readonly Token[][], base: number, starts: readonly number[]): BlockPlacement[] {
  return blocks.map((tokens, index) => {
    const line = tokens[0]?.map?.[0]
    const offset = line === undefined ? undefined : starts[line]
    return offset === undefined
      ? { tokens, key: base + index, start: -1 }
      : { tokens, key: base + offset, start: base + offset }
  })
}

/**
 * Render one top-level block through markdown-it's own renderer.
 * @param block - the block's tokens and key.
 * @returns the cached block.
 */
function renderBlock(block: BlockPlacement): RenderedBlock {
  return { key: block.key, html: markdown.renderer.render([...block.tokens], markdown.options, {}) }
}

/**
 * Report whether text contains a CommonMark closing fence.
 * @param text - the region after an opening fence line.
 * @param marker - the fence's marker character.
 * @param markerLength - the opening marker's length.
 * @returns whether a closing fence line exists.
 */
function containsClosingFence(text: string, marker: '`' | '~', markerLength: number): boolean {
  let start = 0
  while (start <= text.length) {
    let end = start
    while (end < text.length && text[end] !== '\n' && text[end] !== '\r') end += 1
    const line = text.slice(start, end)
    let indent = 0
    while (indent < 3 && line[indent] === ' ') indent += 1
    let run = indent
    while (line[run] === marker) run += 1
    if (run - indent >= markerLength && /^[ \t]*$/u.test(line.slice(run))) return true
    if (end === text.length) return false
    start = text[end] === '\r' && text[end + 1] === '\n' ? end + 2 : end + 1
  }
  return false
}

/**
 * Render one streaming document incrementally. One instance accumulates one
 * append-only document; non-append input resets it.
 */
export class IncrementalMarkdownRenderer {
  private previousText = ''
  private tailStart = 0
  private frozen: RenderedBlock[] = []
  private generation = 0
  private cachedText: string | null = null
  private cachedFrame: IncrementalFrame | null = null
  private openFence: OpenFenceState | null = null

  /**
   * Render the accumulated document.
   * @param text - the full accumulated Markdown source.
   * @returns the document as ordered blocks; frozen blocks keep their identity.
   */
  render(text: string): IncrementalFrame {
    if (text === this.cachedText && this.cachedFrame !== null) return this.cachedFrame
    if (!text.startsWith(this.previousText)) this.reset()
    this.previousText = text

    if (this.openFence !== null) {
      const advanced = this.advanceOpenFence(text)
      if (advanced !== null) return this.store(text, advanced)
      // The fence closed or the input diverged: parse it as an ordinary block.
      this.openFence = null
    }

    const base = this.tailStart
    const slice = text.slice(base)
    const starts = lineStarts(slice)
    const placed = placeBlocks(splitTopLevelBlocks(markdown.parse(slice, {})), base, starts)
    const freezeCount = Math.max(0, placed.length - UNSTABLE_TAIL_BLOCKS)
    if (freezeCount > 0) {
      for (const block of placed.slice(0, freezeCount)) this.frozen.push(renderBlock(block))
      const firstUnstable = placed[freezeCount]
      if (firstUnstable !== undefined && firstUnstable.start >= 0) this.tailStart = firstUnstable.start
    }
    const tail = placed.slice(freezeCount)
    const opened = this.openTrailingFence(text, tail, starts, base)
    if (opened !== null) return this.store(text, opened)
    return this.store(text, {
      blocks: [...this.frozen, ...tail.map(renderBlock)],
      generation: this.generation,
    })
  }

  /** Drop all retained state after non-append input. */
  private reset(): void {
    this.previousText = ''
    this.tailStart = 0
    this.frozen = []
    this.openFence = null
    this.cachedText = null
    this.cachedFrame = null
    this.generation += 1
  }

  /** Remember one frame so a re-executing render path stays idempotent. */
  private store(text: string, frame: IncrementalFrame): IncrementalFrame {
    this.cachedText = text
    this.cachedFrame = frame
    return frame
  }

  /**
   * Extend a retained trailing fence and freeze the blocks before it.
   * @param text - the full accumulated source.
   * @param tail - the parse's unstable tail.
   * @param starts - line start offsets of the parsed slice.
   * @param base - absolute offset the parsed slice starts at.
   * @returns the frame when the tail ends in an open fence, otherwise null.
   */
  private openTrailingFence(
    text: string,
    tail: readonly BlockPlacement[],
    starts: readonly number[],
    base: number,
  ): IncrementalFrame | null {
    const last = tail.at(-1)
    const token = last?.tokens[0]
    if (last === undefined || token === undefined) return null
    if (last.tokens.length !== 1 || token.type !== 'fence') return null
    // Extra attributes would change the opening tag this path builds itself.
    if (token.attrs !== null) return null
    const markup = token.markup
    const marker = markup[0]
    if ((marker !== '`' && marker !== '~') || markup.length < 3) return null
    const line = token.map?.[0]
    if (line === undefined) return null
    // An unterminated opening line can still grow its info string, so only a
    // complete opening line makes the body a stable frontier.
    const nextLineStart = starts[line + 1]
    if (nextLineStart === undefined) return null
    const contentStart = base + nextLineStart
    const content = text.slice(contentStart)
    // CRLF bodies reach the renderer as LF, and an indented opening line
    // strips that indentation from every body line; this path escapes raw
    // text, so it serves only the verbatim body the parser kept unchanged.
    if (content.includes('\r')) return null
    if (last.start < 0 || /^ {1,3}/u.test(text.slice(last.start, contentStart))) return null
    if (containsClosingFence(content, marker, markup.length)) return null
    // The parser strips heading indentation from fence bodies; this path only
    // escapes raw text, so it serves fences whose body the parser kept verbatim.
    if (token.content !== content) return null
    const info = token.info ?? ''
    // markdown-it unescapes the info string; only a literal one keeps the tag predictable.
    if (info.includes('\\') || info.includes('&')) return null
    const infoText = info.trim()
    const langName = infoText === '' ? '' : (infoText.split(/(\s+)/u)[0] ?? '')
    const openingHtml = langName === ''
      ? '<pre><code>'
      : `<pre><code class="${LANG_PREFIX}${escapeHtml(langName)}">`
    // Nothing after an open fence can reshape the blocks before it.
    this.frozen.push(...tail.slice(0, -1).map(renderBlock))
    if (last.start >= 0) this.tailStart = last.start
    const state: OpenFenceState = {
      marker,
      markerLength: markup.length,
      contentStart,
      openingHtml,
      blockKey: last.key,
      escaped: '',
      committedLength: 0,
    }
    const frame = this.extendFence(state, content)
    this.openFence = state
    return frame
  }

  /**
   * Advance the retained fence one update.
   * @param text - the full accumulated source.
   * @returns the new frame, or null when the fence closed or the input diverged.
   */
  private advanceOpenFence(text: string): IncrementalFrame | null {
    const state = this.openFence
    if (state === null) return null
    const content = text.slice(state.contentStart)
    // A CRLF body no longer matches the escaped prefix this state retains.
    if (content.includes('\r')) return null
    if (containsClosingFence(content, state.marker, state.markerLength)) return null
    return this.extendFence(state, content)
  }

  /**
   * Escape only the fence lines that completed since the previous frame.
   * @param state - the retained fence state; its committed fields advance.
   * @param content - the fence body accumulated so far.
   * @returns the frame with the whole document's blocks.
   */
  private extendFence(state: OpenFenceState, content: string): IncrementalFrame {
    const lastBreak = content.lastIndexOf('\n')
    const committed = lastBreak < 0 ? '' : content.slice(0, lastBreak + 1)
    if (committed.length > state.committedLength) {
      state.escaped += escapeHtml(committed.slice(state.committedLength))
      state.committedLength = committed.length
    }
    const pending = content.slice(state.committedLength)
    const html = `${state.openingHtml}${state.escaped}${escapeHtml(pending)}</code></pre>\n`
    return { blocks: [...this.frozen, { key: state.blockKey, html }], generation: this.generation }
  }
}
