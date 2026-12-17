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

Only `packages/chat-markdown-it` is a DeepSeek Harness bundle. The other packages are private workspace libraries that it bundles into its artifacts:

- `package.json` declares `dsh.bundle.patch` (the Loader patch that inserts the plugin row) and `dsh.client` (the browser half's declaration).
- `lib/index.js` is the Host half; `lib/client.js` is the browser half, wrapped in the `window.__ModuleLoader__.load({ id, factory })` registration the Harness browser kernel expects.
- `cordis.patch.yml` inserts the row; install the package directory through **Plugins > Add plugin** or the Plugin Manager.

Each package builds independently with Rollup (`rollup.config.mjs`); the internal packages emit ESM + declarations, and `packages/chat-markdown-it` bundles their outputs into the Host, Client, Markmap and Mermaid artifacts. React stays external (the kernel supplies it through the shared module table), and the other runtime dependencies are inlined into the installable bundle.

## Contract pins

Browser contracts consumed by these plugins are copied into each package as TypeScript interfaces, with the DeepSeek Harness version they mirror recorded at the top of the file. Re-read the owning DSH packages after a Harness upgrade.

## Releasing

Versioning and publishing use changesets and the release workflow; see [.changeset/README.md](.changeset/README.md).
