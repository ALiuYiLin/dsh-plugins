# dsh-plugins

A pnpm workspace of DeepSeek Harness plugin bundles.

```
packages/
  chat-markdown-it/   assistant rows rendered with markdown-it (shadows the built-in renderer)
```

## Requirements

- Node `>= 24`
- pnpm `11` (`corepack enable pnpm`)

## Commands

```sh
pnpm install          # install workspace dependencies
pnpm run build        # build every package's lib/ artifacts
pnpm run typecheck    # tsc for every package
pnpm run test         # unit tests (node --test)
pnpm run clean        # remove build output
```

## How a bundle works

Each package under `packages/` is a DeepSeek Harness bundle:

- `package.json` declares `dsh.bundle.patch` (the Loader patch that inserts the plugin row) and `dsh.client` (the browser half's declaration).
- `lib/index.js` is the Host half; `lib/client.js` is the browser half, wrapped in the `window.__ModuleLoader__.load({ id, factory })` registration the Harness browser kernel expects.
- `cordis.patch.yml` inserts the row; install the package directory through **Plugins > Add plugin** or the Plugin Manager.

`scripts/build.mjs` in each package bundles the browser half with esbuild, keeps React external (the kernel supplies it through the shared module table), and inlines every other dependency.

## Contract pins

Browser contracts consumed by these plugins are copied into each package as TypeScript interfaces, with the DeepSeek Harness version they mirror recorded at the top of the file. Re-read the owning DSH packages after a Harness upgrade.

## Releasing

Versioning and publishing use changesets and the release workflow; see [.changeset/README.md](.changeset/README.md).

