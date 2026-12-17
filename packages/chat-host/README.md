# @dsh-plugins/chat-host

[中文](README.zh.md)

Node-side static services for the chat Markdown plugin. A demo is a folder whose build output is `dist/index.html`; this package serves it to sandboxed iframes and serves the browser-side lazy modules. It does not compile, bundle, or open demo sites.

## Responsibilities

- `createDemoId`: create a stable `d-<hex>` id
- `createRequestDir`: create `<demoRoot>/<workspace>/<id>/`
- `resolveDemoEntry` / `resolveDemoAsset`: resolve `dist/index.html` or any asset inside a demo folder by stable id across workspaces (the empty asset path defaults to `dist/index.html`)
- `registerIslandRoutes`:
  - `GET /dsh-markdown-it/demo/<id>/...` — static demo files and relative assets, with the preview entry at `dist/index.html`
  - `GET /dsh-markdown-it/demo-origin` — advertise the ephemeral loopback-only static origin used by DSH's right-Sidebar Browser tab
  - `GET /dsh-markdown-it/mermaid.js`, `/markmap.js`, `/react-compiler.js` — lazy browser modules
  - `GET /dsh-markdown-it/katex/fonts/...` — KaTeX fonts
- `createDemoCheckTool`: prepare a stable demo directory and validate `dist/index.html` exists

The package is Node-only. It no longer depends on esbuild or Sucrase; static demo files are built by the demo author's own toolchain.

The main DSH HTTP API refuses cross-site navigation (`Sec-Fetch-Site: cross-site` / opaque `Origin`) from the desktop app origin, including anonymous routes. `registerIslandRoutes` therefore also starts a read-only static demo server bound to `127.0.0.1` on an ephemeral port; the Client asks for its origin and opens `dist/index.html` there in DSH's sidebar Browser tab. This server exposes no DSH API and no write methods.

## Build and tests

```sh
pnpm --filter @dsh-plugins/chat-host typecheck
pnpm --filter @dsh-plugins/chat-host test
pnpm --filter @dsh-plugins/chat-host build
```

Rollup writes `lib/index.js`; declarations are emitted to `lib/*.d.ts`. Tests live in `test/`, beside `src/`.

## DSH adapter

This package exports the Host services and route registration. The installable `dsh-chat-markdown-it` package keeps the DSH `apply(ctx)` adapter, registers the shipped skill and supplies the `dsh.bundle` / `dsh.client` manifest.
