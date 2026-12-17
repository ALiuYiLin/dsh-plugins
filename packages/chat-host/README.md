# @dsh-plugins/chat-host

[中文](README.zh.md)

Node-side compilation and demo services for the chat Markdown plugin. It compiles inline `::: react` source and bundles `::: demo` entry files; the browser only imports the resulting module URLs.

## Responsibilities

- `compileModule`: validates explicit React imports, transpiles TSX with esbuild automatic JSX, and wraps the result in an ESM facade whose `require` bridge reads the page React runtime
- `buildDemo`: bundles a demo entry with esbuild, including relative imports, npm packages, CSS and local images
- `resolveDemoEntry`: resolves stable demo ids across workspace directories, with legacy turn/step relative paths kept for compatibility
- `createDemoId`: creates a stable `d-<hex>` id
- `registerIslandRoutes`: registers `/dsh-markdown-it/compile`, `/demo`, `/open`, `/module/*`, Mermaid/Markmap and KaTeX font routes
- `createDemoCheckTool`: builds the model-facing `demo_check` tool definition
- `openWithDefaultApp` (internal): opens a demo with the operating system's default app

The package is Node-only. It uses `esbuild` for TSX/JSX transformation and import analysis; `react` and `react/jsx-runtime` are the only inline imports allowed. It has no React view code. Author modules are standard ESM now: they import React and hooks explicitly, with no injected hook names.

## Build and tests

```sh
pnpm --filter @dsh-plugins/chat-host typecheck
pnpm --filter @dsh-plugins/chat-host test
pnpm --filter @dsh-plugins/chat-host build
```

Rollup writes `lib/index.js`; type declarations are emitted to `lib/*.d.ts`. Tests live in `test/`, beside `src/`.

## DSH adapter

This package exports the Host services and route registration. The installable `dsh-chat-markdown-it` package keeps the DSH `apply(ctx)` adapter, registers the shipped skill and supplies the `dsh.bundle` / `dsh.client` manifest.
