# @dsh-plugins/chat-client

[中文](README.zh.md)

Browser-side UI and DSH integration for the chat Markdown plugin.

## Responsibilities

- Cordis browser entry (`apply`, `inject`): registers the stylesheets, dictionaries, island runtime and the `assistant-step` slot cell
- Assistant row rendering (`src/view/AssistantStepView.tsx`) and streaming Markdown blocks
- Island mounting (`src/view/islands.tsx`): compiles/mounts `::: react` and `::: demo`, and lazily loads Markmap/Mermaid runtimes
- Diagram UI: Markmap node shapes, Level folding, fullscreen preview; Mermaid zoom/pan/fullscreen
- Demo shell: source viewing, copy, open, collapse
- All VitePress-derived styles scoped under `.dsh-mdit`
- Lazy entry points: `markmap-entry` and `mermaid-entry`

`src/index.ts` is the browser kernel entry. DSH's `dsh.client` manifest is declared by the installable `dsh-chat-markdown-it` package, not by this library.

## Dependencies

- `@dsh-plugins/mdit-render` for Markdown, code highlighting and math
- `@dsh-plugins/mdit-contracts` for island kinds, translation and protocol types
- React / ReactDOM are external page modules
- Markmap and Mermaid libraries are only pulled in by their lazy entry points

## Build and tests

```sh
pnpm --filter @dsh-plugins/chat-client typecheck
pnpm --filter @dsh-plugins/chat-client test
pnpm --filter @dsh-plugins/chat-client build
```

Rollup writes `lib/index.js`, `lib/markmap-entry.js` and `lib/mermaid-entry.js`; declarations are emitted to `lib/*.d.ts`. Tests live in `test/`, beside `src/`.
