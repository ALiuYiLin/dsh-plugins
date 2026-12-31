# dsh-plugins

A pnpm workspace of DeepSeek Harness plugin bundles.

```
packages/
  chat-markdown-it/   installable DSH bundle: manifest, patch, docs, skill and thin adapters
  chat-client/        browser UI, Slot entry, island mounting, sandboxed demo shell, inline TSX transpiler and diagram runtimes
  chat-devtools/      debug bundle: /chat-dev plays local Markdown fixtures
  chat-host/          Node-side static demo routes, lazy script serving and demo tool
  mdit-render/        Markdown → HTML/block renderer, env and incremental streaming
  mdit-contracts/     shared island/translator/runtime-global contracts
```

## Requirements

- Node `>= 24`
- pnpm `11` (`corepack enable pnpm`)

## Install from npm

In DeepSeek Harness open **Plugins** and install the exact supported version:

```text
dsh-chat-markdown-it@0.12.1
```

Pin the version rather than using the bare package name while pnpm's release-age policy can resolve it to an older release: `0.12.0` supports DSH `0.3.x` only, and `0.11.0` carries an `esbuild` runtime dependency and asks for build-script approval. `0.12.1` targets DSH `^0.4.0-rc.2` and has an empty `dependencies` map; keep it that way for every release and pin the exact supported version in plugin indexes and install instructions.

## Commands

```sh
pnpm install          # install workspace dependencies
pnpm run build        # build the installable bundle's lib/ artifacts
pnpm run typecheck    # tsc for every package
pnpm run test         # unit tests (node --test)
pnpm run clean        # remove build output
```

Each package keeps its tests in a `test/` directory beside `src/` and builds independently with Rollup (`rollup.config.mjs`).

## How a bundle works

`packages/chat-markdown-it` (published as `dsh-chat-markdown-it`) and `packages/chat-devtools` (the local debug bundle `dsh-chat-devtools`) are DeepSeek Harness bundles. The other packages are private workspace libraries that are bundled into their artifacts:

- `package.json` declares `dsh.bundle.patch` (the Loader patch that inserts the plugin row) and `dsh.client` (the browser half's declaration).
- `lib/index.js` is the Host half; `lib/client.js` is the browser half, wrapped in the `window.__ModuleLoader__.load({ id, factory })` registration the Harness browser kernel expects.
- `cordis.patch.yml` inserts the row; install the package through **Plugins > Add plugin** or the Plugin Manager.

Each package builds independently with Rollup (`rollup.config.mjs`); the internal packages emit ESM + declarations, and `packages/chat-markdown-it` bundles their outputs into the Host, Client, Markmap and Mermaid artifacts. React stays external (the kernel supplies it through the shared module table), and the other runtime dependencies are inlined into the installable bundle. Keep the published package's `dependencies` empty.

## Contract pins

Browser contracts consumed by these plugins are copied into each package as TypeScript interfaces, with the DeepSeek Harness version they mirror recorded at the top of the file. Re-read the owning DSH packages after a Harness upgrade.

## Releasing

Versioning and publishing use changesets and the release workflow; see [.changeset/README.md](.changeset/README.md).
