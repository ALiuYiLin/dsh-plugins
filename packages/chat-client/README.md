# @dsh-plugins/chat-client

[English](README.md)

Browser-side UI and DSH integration for the chat Markdown plugin.

## Responsibilities

- Cordis browser entry (`apply`, `inject`): registers the stylesheets, dictionaries, island runtime and the `assistant-step` slot cell
- Assistant row rendering (`src/view/AssistantStepView.tsx`) and streaming Markdown blocks
- Island mounting (`src/view/islands.tsx`): transpiles `::: react` in the browser and mounts `::: demo` as a sandboxed iframe
- Inline React transpiler (`src/react-compiler.ts`): lazy-loaded Sucrase/TSX transform; only `react` and `react/jsx-runtime` imports are allowed; `react-dom` is not available
- Demo shell (`src/view/DemoShell.tsx`): sandboxed iframe, optional height/theme postMessage bridge, and an Open button that asks the Host for its loopback demo origin and loads `dist/index.html` in DSH's right-Sidebar Browser tab through the optional `sidebarRight` service
- Diagram UI: Markmap node shapes, Level folding, fullscreen preview; Mermaid zoom/pan/fullscreen
- All VitePress-derived styles scoped under `.dsh-mdit`
- Lazy entry points: `markmap-entry`, `mermaid-entry`, `react-compiler-entry`
- Preview entry (`@dsh-plugins/chat-client/preview`): `ChatMarkdownPreview`, the chat-markdown-it locale namespace, island runtime helper and `setDemoSidebarRight` for debug tools; it renders synthetic assistant text blocks through the production `AssistantStepView`

`src/index.ts` is the browser kernel entry. DSH's `dsh.client` manifest is declared by the installable `dsh-chat-markdown-it` package, not by this library.

## Dependencies

- `@dsh-plugins/mdit-render` for Markdown, code highlighting and math
- `@dsh-plugins/mdit-contracts` for island kinds, runtime global and translator types
- React / ReactDOM are external page modules
- Markmap and Mermaid libraries are only pulled in by their lazy entry points

## Build and tests

```sh
pnpm --filter @dsh-plugins/chat-client typecheck
pnpm --filter @dsh-plugins/chat-client test
pnpm --filter @dsh-plugins/chat-client build
```

Rollup writes `lib/index.js`, `lib/markmap-entry.js`, `lib/mermaid-entry.js` and `lib/react-compiler-entry.js`; declarations are emitted to `lib/*.d.ts`. Tests live in `test/`, beside `src/`.
