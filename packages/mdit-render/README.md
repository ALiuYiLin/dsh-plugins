# @dsh-plugins/mdit-render

[中文](README.zh.md)

Markdown to HTML/blocks with `markdown-it`. This is the pure rendering core of the chat Markdown plugin; it does not import React, the DOM, Node built-ins, or DSH services.

## Features

- GFM tables, task lists, footnotes, strikethrough, CJK-friendly emphasis
- Shiki syntax highlighting through the shared fence renderer
- KaTeX inline `$...$` and display `$$...$$` math; `math` fences remain code
- Local file links, workspace image resolution and link/image env hooks
- `:::` containers emitted as inert island markup for `react`, `demo`, `mermaid`, and `markmap`
- Incremental rendering that freezes completed top-level blocks and reparses only the tail

## Public API

```ts
import {
  renderMarkdown,
  IncrementalMarkdownRenderer,
  renderFenceHtml,
  type MarkdownEnv,
} from '@dsh-plugins/mdit-render'

const html = renderMarkdown('# Hello', { copyLabel: 'Copy' })
const frame = new IncrementalMarkdownRenderer().render(source, env)
```

Main exports:

- `renderMarkdown(source, env)`
- `IncrementalMarkdownRenderer`
- `RenderedBlock`, `IncrementalFrame`
- `MarkdownEnv`
- `renderFenceHtml`, `DEFAULT_FENCE_LABELS`
- `renderIslandMarkup`
- `demoLabel`, `setDemoTranslator`

The shared `markdown` parser instance is also exported for advanced consumers.

## Build and tests

```sh
pnpm --filter @dsh-plugins/mdit-render typecheck
pnpm --filter @dsh-plugins/mdit-render test
pnpm --filter @dsh-plugins/mdit-render build
```

Rollup produces `lib/index.js`; declarations are emitted to `lib/*.d.ts`. Tests live in `test/`, beside `src/`.
