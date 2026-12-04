# dsh-chat-markdown-it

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
