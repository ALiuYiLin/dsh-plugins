# markdown-it chat renderer

Replaces the Chat transcript's assistant renderer with a markdown-it pipeline. Every assistant row — streaming, settled, and interrupted — renders its prose and reasoning through markdown-it instead of the built-in Micromark parser and React element renderer.

## What changes

- Assistant prose and reasoning blocks render through markdown-it with raw HTML disabled.
- Streaming replies render incrementally: all but the trailing two top-level blocks freeze as stable React elements and only the source tail re-parses on each chunk.
- GFM tables, strikethrough, task lists, and footnotes; CJK-adjacent emphasis renders as strong text.
- Fenced code renders through one shared fence builder: Shiki highlighting with the GitHub light and dark themes, a language label, and a copy button.
- Tables carry `tabindex="0"` so an overflowing table can be scrolled from the keyboard; absolute HTTP(S) links get `target="_blank"` and `rel="noreferrer noopener"`.
- Reasoning blocks become a disclosure row whose summary is the first line of the block.
- Durable image blocks resolve through the Chat view's authorized image loader.
- Interrupted replies keep their stopped marker.
- Document styles are ported from VitePress's default theme (`vp-doc.css`), with `.vp-doc` renamed to `.dsh-mdit` and its design variables mapped onto DeepSeek Harness theme tokens.

The replacement is a Slot cell shadow: the bundle registers the `assistant-step` key of the `conversation.chat.node` keyed Slot at priority `-1`, which the Slot registry documents as an intentional presentation replacement. The shipped renderer stays registered underneath, so disabling or removing the bundle restores it without restarting or rebuilding anything.

## What it does not replace

- Tool calls, file reads, diffs, and other tool rows come from their own Chat nodes and render unchanged.
- User messages, turn actions, feedback controls, and the composer are untouched.
- TeX math, file mentions, and local-path image resolution from the built-in pipeline are absent.
- Syntax highlighting covers a bounded grammar set (TypeScript, shell, JSON, Python, HTML, CSS, Markdown, YAML, diff); any other language renders as plain escaped code because the bundle ships no split chunks.
- A streaming fence body is rebuilt on every chunk, highlighting included. Frozen prose blocks still only re-parse their tail.
- Reference-style links and footnotes resolve document-wide, so a reference whose definition sits above the streaming freeze boundary renders literally until the reply settles and the full render replaces it.
- A CRLF fence body or an indented fence opening keeps the ordinary tail parse instead of the fence fast path.

## Source layout

`src/client/` splits by responsibility, and each test sits beside its subject:

| Path | Responsibility |
|---|---|
| `index.ts` | Cordis browser entry: services, stylesheet, dictionaries, Slot registration |
| `contracts.ts` | The DeepSeek Harness browser contracts this bundle reads |
| `locale.ts` | Locale namespace and dictionaries |
| `view/` | The assistant row: React component, block selection, stylesheet |
| `render/` | markdown-it pipeline, incremental streaming renderer, highlighting, and per-feature renderer rules (`render/plugins/`) |

The host half, `src/index.ts`, is an empty apply that exists only so the Loader can activate the row.

## Styles

The document rules in `view/styles.css` are ported from VitePress's default theme (`vp-doc.css`, MIT licensed), with `.vp-doc` renamed to `.dsh-mdit`. The `--vp-*` design variables are mapped once onto DeepSeek Harness theme tokens, so the ported rules follow the application's light and dark palettes instead of VitePress's own.

## Install

Build the bundle, then install its directory:

```sh
pnpm install
pnpm --filter @dsh-plugins/chat-markdown-it build
```

In DeepSeek Harness open **Plugins** and add the local directory `packages/chat-markdown-it`, or install it through the Plugin Manager tool with that absolute directory as the target. The plugin row is `chat-markdown-it`.

Remove the bundle to restore the built-in renderer.

## Contract source

`src/client/contracts.ts` mirrors the DeepSeek Harness browser contracts this bundle reads (`conversation.chat.node` and its `assistant-step` payload) as shipped with dsh 0.2.3-alpha.3. Re-read `@deepseek-ai/dsh-client-ui-chat` and `@deepseek-ai/dsh-client-ui-slots` after a dsh upgrade.
