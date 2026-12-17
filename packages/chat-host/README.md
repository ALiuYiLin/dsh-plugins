# @dsh-plugins/chat-host

[中文](README.zh.md)

Node-side static services for the chat Markdown plugin. Demos are plain static folders with an `index.html`; this package serves them to sandboxed iframes and serves the browser-side lazy modules. It does not compile or bundle demo sites.

## Responsibilities

- `createDemoId`: create a stable `d-<hex>` id
- `createRequestDir`: create `<demoRoot>/<workspace>/<id>/`
- `resolveDemoEntry` / `resolveDemoAsset`: resolve `index.html` or any asset inside a demo folder by stable id across workspaces
- `registerIslandRoutes`:
  - `GET /dsh-markdown-it/demo/<id>/...` — static demo files and relative assets
  - `POST /dsh-markdown-it/open` — open the demo `index.html` with the OS default application
  - `GET /dsh-markdown-it/mermaid.js`, `/markmap.js`, `/react-compiler.js` — lazy browser modules
  - `GET /dsh-markdown-it/katex/fonts/...` — KaTeX fonts
- `createDemoCheckTool`: prepare a stable demo directory and validate `index.html` exists

The package is Node-only. It no longer depends on esbuild or Sucrase; static demo files are built by the demo author's own toolchain.

## Build and tests

```sh
pnpm --filter @dsh-plugins/chat-host typecheck
pnpm --filter @dsh-plugins/chat-host test
pnpm --filter @dsh-plugins/chat-host build
```

Rollup writes `lib/index.js`; declarations are emitted to `lib/*.d.ts`. Tests live in `test/`, beside `src/`.

## DSH adapter

This package exports the Host services and route registration. The installable `dsh-chat-markdown-it` package keeps the DSH `apply(ctx)` adapter, registers the shipped skill and supplies the `dsh.bundle` / `dsh.client` manifest.
