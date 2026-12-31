# dsh-chat-markdown-it

## 0.12.1

### Patch Changes

- b28612a: Declare compatibility with DeepSeek Harness `^0.4.0-rc.2` so both bundles load again after the 0.4 runtime upgrade.

## 0.12.0

### Minor Changes

- 677c862: Render `:::demo` as a static HTML site in a sandboxed iframe and move inline `:::react` TSX transpilation to the browser. Demos now build their own output at `dist/index.html` with assets under `dist/`; `demo_check` prepares/validates folders instead of bundling, and the Host keeps only static routes, lazy script serving and an ephemeral loopback-only static origin. The demo card's Open action loads the built entry on that origin in DSH's right-Sidebar Browser tab instead of the operating system default application.
- f3352d4: `:::react` now uses standard ESM imports: authors explicitly import React and hooks. The Host validates imports, uses esbuild automatic JSX and bridges `react` / `react/jsx-runtime` to the page's existing React instance. There is no injected hook whitelist and no compatibility fallback for old import-less author components; npm packages and relative files remain `:::demo`.

### Patch Changes

- 2ee07eb: Declare the supported DSH range (`engines.dsh`) and eager Client loading, rewrite plugin metadata for end users with localized single-image detail pages, and correct the profile demo-root documentation.
- 898b1fc: Split the internal implementation into focused workspace packages: `@dsh-plugins/mdit-render`, `@dsh-plugins/mdit-contracts`, `@dsh-plugins/chat-host`, and `@dsh-plugins/chat-client`. The installable DSH bundle keeps its existing package name and remains the single plugin entry.

## 0.11.0

### Minor Changes

- 4d43b78: Give demo components stable ids: `demo_check` now creates `<workspace>/<id>/`, returns the id, and compiles later calls through that id. `:::demo` resolves the id from the block body without relying on the message turn/step; absolute entry paths remain supported.
- a0877bb: Markmap: add the native Level toolbar menu for fold-depth control, and a Classic/Cards/Minimal node-shape selector; add a fullscreen preview that fits the map to the viewport. Move the Mermaid fullscreen close button to the panel's top-left so it no longer competes with the application window controls.

## 0.10.0

### Minor Changes

- b822905: Ship the `chat-markdown` skill with the bundle so every installation advertises the renderer's Markmap, Mermaid, KaTeX, callout, author-component, and demo syntax. The skill tells the model to render those blocks inline instead of building a project or taking screenshots for a chat-only request.
  
  Make diagrams and author components container-only, and reserve fenced code for code: `:::mermaid`, `:::markmap`, and `::: react` render the special blocks; fenced blocks tagged `mermaid`, `markmap`, `jsx`, or `math` remain ordinary code. Math renders only from `$...$` and `$$...$$`.

## 0.9.0

### Minor Changes

- 2840473: Render Markmap mindmaps from `:::markmap` containers and `markmap` fences through a lazily served `lib/markmap.js`, with pan, zoom, fold, a toolbar, and light/dark theme support.

### Patch Changes

- 62e82e0: Use Markmap's cards theme for rounded-card nodes, require Ctrl/Cmd + wheel for zoom so a bare wheel scrolls the transcript, and tune each Ctrl/Cmd + wheel notch to about 10% zoom.

## 0.8.0

### Minor Changes

- 45fc944: Render inline and display TeX with KaTeX: `$...$`, `$$...$$`, and ` ```math ` fences, with fonts served from the Host's KaTeX asset route, `trust: false`, and invalid formulas shown as error text instead of throwing.
- 5792c85: Open local Markdown file links through Chat's file opener, including `#L12` and `:24-30` line suffixes, and resolve relative or absolute local image destinations through the authenticated `api/file` route.

### Patch Changes

- a4866eb: Keep Mermaid diagrams sharp and the fullscreen preview readable: labels render as SVG text instead of rasterized HTML, the zoom wrapper no longer keeps a persistent transform layer, the backdrop drops its blur layer, the fullscreen panel is opaque, and the close control is a bordered, shadowed button with a brand hover state.

## 0.7.0

### Minor Changes

- 623bc64: Render `mermaid` fences and `:::mermaid` containers as interactive diagrams: the Host serves Mermaid as a lazy ES module, and the card follows the light/dark theme with zoom, pan, reset, and fullscreen.

## 0.6.0

### Minor Changes

- 12e2aea: Publish the Chat markdown renderer as the unscoped `dsh-chat-markdown-it` package, including the `:::demo` runtime component bundler, callout containers, the VitePress-based document theme, and the `demo_check` tool.
