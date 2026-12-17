# @dsh-plugins/mdit-contracts

[中文](README.zh.md)

Shared types and constants for the `dsh-chat-markdown-it` workspace. This package has no runtime dependencies and is safe to import from both Node and the browser.

## Exports

- Island kinds: `REACT_ISLAND_KIND`, `DEMO_ISLAND_KIND`, `MERMAID_ISLAND_KIND`, `MARKMAP_ISLAND_KIND`
- `IslandKind`
- `Translate`, the locale function used by the renderer
- Compile protocol: `CompileRequest`, `CompileResponse`
- Demo protocol: `DemoRequest`, `DemoResponse`

These contracts are the boundary between `mdit-render`, `chat-host`, and `chat-client`. Keep changes backward compatible within the same major protocol version.

## Development

```sh
pnpm --filter @dsh-plugins/mdit-contracts typecheck
pnpm --filter @dsh-plugins/mdit-contracts build
```

The Rollup build writes `lib/index.js`; `tsc -p tsconfig.build.json` writes `lib/index.d.ts`.
