# markdown-it chat renderer

Replaces the Chat transcript's assistant renderer with a markdown-it pipeline. Every assistant row — streaming, settled, and interrupted — renders its prose and reasoning through markdown-it instead of the built-in Micromark parser and React element renderer.

## What changes

- Assistant prose and reasoning blocks render through markdown-it with raw HTML disabled.
- Streaming replies render incrementally: all but the trailing two top-level blocks freeze as stable React elements, only the source tail re-parses on each chunk, and a trailing unclosed fence escapes only its newly completed lines.
- Reasoning blocks become a disclosure row whose summary is the first line of the block.
- Durable image blocks resolve through the Chat view's authorized image loader.
- Interrupted replies keep their stopped marker.

The replacement is a Slot cell shadow: the bundle registers the `assistant-step` key of the `conversation.chat.node` keyed Slot at priority `-1`, which the Slot registry documents as an intentional presentation replacement. The shipped renderer stays registered underneath, so disabling or removing the bundle restores it without restarting or rebuilding anything.

## What it does not replace

- Tool calls, file reads, diffs, and other tool rows come from their own Chat nodes and render unchanged.
- User messages, turn actions, feedback controls, and the composer are untouched.
- Markdown features that the built-in pipeline adds through extensions are absent: TeX math, syntax-highlighted fences, file mentions, and local-path image resolution.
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
| `render/` | markdown-it rendering: shared parser, settled render, incremental streaming renderer |

The host half, `src/index.ts`, is an empty apply that exists only so the Loader can activate the row.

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
