# markdown-it chat renderer

[中文](README.zh.md)

Replaces the Chat transcript's assistant renderer with a markdown-it pipeline. Every assistant row — streaming, settled, and interrupted — renders its prose and reasoning through markdown-it instead of the built-in Micromark parser and React element renderer.

## What changes

- Assistant prose and reasoning blocks render through markdown-it with raw HTML disabled.
- Streaming replies render incrementally: all but the trailing two top-level blocks freeze as stable React elements and only the source tail re-parses on each chunk.
- GFM tables, strikethrough, task lists, and footnotes; CJK-adjacent emphasis renders as strong text.
- Fenced code renders through one shared fence builder: Shiki highlighting with the GitHub light and dark themes, a language label, and a copy button.
- `::: react` author containers are transpiled in the browser and mounted as React components (see [Author components](#author-components)).
- Tables carry `tabindex="0"` so an overflowing table can be scrolled from the keyboard; absolute HTTP(S) links get `target="_blank"` and `rel="noreferrer noopener"`.
- Reasoning blocks become a disclosure row whose summary is the first line of the block.
- Durable image blocks resolve through the Chat view's authorized image loader.
- Interrupted replies keep their stopped marker.
- Document styles are ported from VitePress's default theme (`styles/`), with `.vp-doc` renamed to `.dsh-mdit` and the theme's own palette kept; only the page-shell layout offsets are zeroed and the webfonts are replaced by the application font stacks.

The replacement is a Slot cell shadow: the bundle registers the `assistant-step` key of the `conversation.chat.node` keyed Slot at priority `-1`, which the Slot registry documents as an intentional presentation replacement. The shipped renderer stays registered underneath, so disabling or removing the bundle restores it without restarting or rebuilding anything.

## What it does not replace

- Tool calls, file reads, diffs, and other tool rows come from their own Chat nodes and render unchanged.
- User messages, turn actions, feedback controls, and the composer are untouched.
- File mentions from the built-in pipeline are absent.
- Syntax highlighting covers a bounded grammar set (TypeScript, shell, JSON, Python, HTML, CSS, Markdown, YAML, diff); any other language renders as plain escaped code because the bundle ships no split chunks.
- A streaming fence body is rebuilt on every chunk, highlighting included. Frozen prose blocks still only re-parse their tail.
- Reference-style links and footnotes resolve document-wide, so a reference whose definition sits above the streaming freeze boundary renders literally until the reply settles and the full render replaces it.
- A CRLF fence body or an indented fence opening keeps the ordinary tail parse instead of the fence fast path.
- Author components can import only `react` and `react/jsx-runtime`; npm packages and relative files belong in `:::demo`. They cannot take props, and each settled row is transpiled separately in the browser.

## Local files and images

- A Markdown link whose destination is a local file opens through Chat's file opener: `[open](./src/render/markdown.ts#L24)`, `[open](src/a.ts:24-30)`, and Windows paths keep their line suffix (`#L24`, `:24`, `:24:5`). URLs and fragment-only links stay ordinary links.
- A local image destination such as `![diagram](docs/diagram.png)` resolves through the authenticated `api/file` route, so a workspace image renders instead of a broken relative URL. Absolute and Windows drive paths work too; remote `http(s)`, `data:`, and protocol-relative sources are untouched.
- Relative image paths resolve against the workspace root (`cwd`). The built-in renderer uses the session's current directory when it differs from the root.
- A file link is inert when the Chat owner supplies no `openFile`.
## Author components and callouts

`::: react` carries a standard ESM/TSX module and renders its default export in place. The author imports React and hooks explicitly; the module must end with `export default`:

````md
::: react
import React, { useState } from 'react'
function Counter() {
  const [count, setCount] = useState(0)
  return <button onClick={() => setCount(count + 1)}>clicked {count} times</button>
}
export default Counter
:::
````

The browser lazily loads a Sucrase-based transpiler, transforms TSX with the automatic JSX runtime, and wraps the result in an ESM facade whose `require` bridge resolves only `react` and `react/jsx-runtime` to the page's existing React instance. This keeps a single React copy and makes all React exports available through ordinary imports, with no injected hook whitelist. `react-dom` is not available, so `createPortal`, `createRoot`, `flushSync`, and `useFormStatus` cannot be used; for npm packages or relative files, use `:::demo`.

Fenced code, including a block tagged `jsx`, remains ordinary code; use the `::: react` container for an author component.

`::: tip` — and `info`, `warning`, `danger`, `note`, `important`, `caution`, `details` — is a callout: its body is ordinary Markdown, rendered inside the Client half's card component with a localized title or the title written after the name (`::: tip Custom`). Any other name renders as a generic card.

How it runs:

- Each container renders as an inert island: a `react` island carries the author module, a callout island carries its rendered HTML plus title. Neither executes as page markup.
- When the row settles, the Client half loads the lazy browser transpiler, transforms the `react` island body, and imports the generated Blob module; callout cards mount directly.
- The transformed module imports React and hooks through its `require` bridge, which reads the page runtime the Client half installs.
- Inline modules exist only for the mounted row; a page refresh recompiles from the message content. There is no Host `/compile` route or module cache.
- A streaming row keeps its islands empty, so a component never mounts against a partial body.
- A nested callout mounts its inner islands after the outer card commits.

**Security:** a `react` module executes with the page's privileges — it can reach `window`, `fetch`, and the DOM. Anything whose text enters the transcript (a model reply, a paste, a poisoned tool result) can therefore run code in the application. Use this renderer only where you accept that.
## Demo sites

`:::demo` renders a self-contained static site in a sandboxed iframe. The folder lives under the profile's demo root — `<profile dir>/demo/<workspace>/<demo id>/` — so it stays out of the user's project and outside the installed package, and each demo gets a stable id:

````md
:::demo
d-1a2b3c4d
:::
````

- `demo_check`, a Host tool, creates a demo directory with a stable id and returns the id and directory. Build the site there with your own toolchain — `package.json`, pnpm/npm (or another package manager) and a project build are all fine; the build output must be `dist/index.html` plus every asset it references under `dist/` (relative URLs work best). The tool does not compile, bundle, or install dependencies.
- Validate the built entry with `demo_check` by passing that `id` and `path: "dist/index.html"`; it checks the file exists and returns the ready `:::demo` block.
- The Host serves the demo folder from `/dsh-markdown-it/demo/<id>/...` as static files, with the preview starting at `dist/index.html`. It has no esbuild demo bundler, no npm dependency resolver, no React runtime shim, and no 3 MiB bundle limit.
- For the Open action, the Host also starts a tiny loopback-only static server on an ephemeral port and advertises it through `/dsh-markdown-it/demo-origin`. DSH's Browser tab is a separate webview: navigating from the desktop app's `dsh-app://app` origin to the DSH API port is cross-site, which the Host API origin fence correctly rejects. The dedicated origin serves only demo files (no DSH API), so the right-Sidebar Browser tab can load `dist/index.html` without weakening the API fence.
- The iframe is sandboxed with `allow-scripts allow-forms allow-modals allow-popups` and **without** `allow-same-origin`: demo scripts cannot read the parent DOM, cookies, or localStorage. It waits for the reply to settle, then loads `dist/index.html`; a streaming row keeps the island empty.
- Demo pages can optionally post `{ type: 'dsh-demo:resize', height }` and `{ type: 'dsh-demo:ready' }` to the parent, and receive `{ type: 'dsh-demo:theme', theme }`. Without those messages the iframe keeps a default height of 480px and uses its own styles.
- The demo card's toolbar opens `dist/index.html` on that loopback demo origin in DSH's right-Sidebar Browser tab (through the built-in `sidebarRight.openTab('browser', ...)` service), not in the operating system's default application. If the Browser tab type is disabled, the card shows an inline error.
- `:::mermaid` containers render diagrams through a lazily served Mermaid module.
- `:::markmap` containers render mindmaps through a lazily served Markmap module.
- Inline/display TeX renders with KaTeX, with fonts served by the Host.
- Local file links open through Chat's file opener with line suffixes, and local image destinations resolve through the authenticated file route.

Demo sites run inside the iframe sandbox, not in the chat document. Network requests and CPU use still need normal trust boundaries; do not put secrets in a demo folder.

## Math

Inline `$...$` and display `$$...$$` render with KaTeX. A fence tagged `math` is ordinary code:

```md
Inline $E=mc^2$ and a display block:

$$
\int_0^1 x^2 \, dx
$$
```

- KaTeX is bundled into the renderer and renders synchronously, so streaming blocks keep stable identity.
- A fence tagged `math` stays an ordinary code block; only `$...$` and `$$...$$` render as math.
- The stylesheet is one of the document sheets; its woff2/woff/ttf faces are served by the Host from `lib/assets/katex/fonts`.
- Math uses `trust: false` and `strict: 'ignore'`; an invalid formula renders KaTeX's error text instead of throwing.
- KaTeX's assistive MathML output stays in the HTML for screen readers.

## Mermaid diagrams

The `:::mermaid` container renders an interactive diagram:

````md
:::mermaid
graph TD
  A[Markdown] --> B[Chat]
:::
````

- Only the container form renders a diagram. A fenced block tagged `mermaid` is ordinary code, so fences keep their normal code-block meaning.
- Mermaid is not part of the renderer bundle. The Host serves `lib/mermaid.js`, the page imports it on the first diagram, and every later diagram reuses it.
- The diagram follows the chat's light/dark theme, renders with `securityLevel: 'strict'`, and supports Ctrl/Cmd + wheel zoom, drag to pan, reset, and a fullscreen view (Esc closes).
- A diagram Mermaid cannot parse shows its error inside the card; the source stays visible as a fallback while loading.

## Markmap mindmaps

The `:::markmap` container renders an interactive mindmap:

```md
:::markmap
# Project
## Compile
- Markdown
- JSX regions
## Render
- React component
- SSR
:::
```

- Only the container form renders a mindmap. A fenced block tagged `markmap` is ordinary code.
- Markmap is not part of the renderer bundle. The Host serves `lib/markmap.js`, the page imports it on the first map, and every later map reuses it.
- Drag to pan, Ctrl/Cmd + wheel to zoom, click a node to fold, and use the toolbar for zoom, fit, expand-all, and the **Level** menu that folds to a chosen depth. A bare wheel scrolls the transcript instead of zooming the map; each Ctrl/Cmd + wheel notch zooms about 10%.
- The card header switches node shapes: Classic (underlined labels), Cards (rounded cards), and Minimal (plain text with thin gray links).
- Fullscreen fits the map to the viewport; Escape or the close button leaves it.
- The map follows the chat's light/dark theme and the selected node shape; headings and list items become nodes, paragraphs and code blocks become notes.
- The container syntax and rendering are ported from `@mdit-react/markmap`.
## Source layout

The code is split into focused workspace packages. Only `packages/chat-markdown-it` is the installable DSH bundle; the other packages are private libraries bundled into its `lib/` outputs.

| Package | Responsibility |
|---|---|
| `packages/mdit-contracts` | Shared island kinds, runtime global and translator types |
| `packages/mdit-render` | markdown-it pipeline, GFM/KaTeX/Shiki, incremental streaming and render env |
| `packages/chat-host` | Node-side static demo routes, lazy script serving and demo tool |
| `packages/chat-client` | Browser entry, React views, sandbox iframe demo shell, inline TSX transpiler, Markmap/Mermaid runtimes and styles |
| `packages/chat-markdown-it` | DSH bundle manifest, patch, locales, docs, skill and thin Host/skill adapters |

Within `chat-client`, `src/index.ts` is the Cordis browser entry, `src/contracts.ts` holds the DSH browser contracts, `src/view/` holds the assistant row, demo iframe shell and styles, and `src/view/styles/` contains the VitePress sheets. The renderer tests live in `mdit-render/test/`; inline TSX transpiler tests live in `chat-client/test/`; static demo route tests live in `chat-host/test/`.

## Styles

The theme sheets under `view/styles/` come from VitePress's default theme (MIT licensed) and are scoped to the row root rather than the page:

| Sheet | Adaptation |
|---|---|
| `base.css` | Preflight wrapped in `.dsh-mdit`, so the reset reaches the document only |
| `vars.css` | `:root` becomes `.dsh-mdit`; `.dark` becomes `body[data-ds-dark-theme] .dsh-mdit` |
| `fonts.css` | Font families only: no Google Fonts import or `@font-face` files ship with the bundle |
| `icons.css` | Variable declarations follow the document root |
| `utils.css`, `components/vp-code-group.css` | Wrapped in `.dsh-mdit` |
| `components/vp-code.css` | Shiki span colors follow the application's dark attribute |
| `components/vp-doc.css` | `.vp-doc` renamed to `.dsh-mdit` |

`view/styles.css` is the row's own sheet and loads last: it zeroes the site-layout offsets VitePress expects from its page shell (`--vp-layout-top-height`, `--vp-extra-scroll-margin`), adds the reasoning/image/stopped chrome and the streaming block wrappers, switches the Shiki palette with the application, and keeps the compact variant. Everything else — link color, code surfaces, inline-code chips, table stripes, custom blocks — keeps the VitePress palette defined in `vars.css`. `packages/chat-client/src/index.ts` installs one `<style data-plugin-css>` element per sheet in that order and removes all of them when the plugin unloads.

## Install

### From npm

In DeepSeek Harness open **Plugins** and install the exact supported package spec:

```text
dsh-chat-markdown-it@0.12.1
```

Pin the version instead of entering the bare package name. Under pnpm's release-age policy a bare `dsh-chat-markdown-it` can temporarily resolve to an older release: `0.12.0` supports DSH `0.3.x` only and is rejected by DSH `0.4.x`, while `0.11.0` still declares an `esbuild` runtime dependency and stops at its build-script approval. `0.12.1` targets DSH `^0.4.0-rc.2` and has no runtime dependencies; its Client, Mermaid, Markmap and browser compiler artifacts are already bundled under `lib/`.

Keep `dependencies` empty in every release. Build-time-only packages belong in `devDependencies` (or the workspace build) and must be bundled into `lib/`; future plugin-index entries and install instructions should pin the exact supported version until the older release is outside pnpm's release-age window.

### Local development

Build the bundle, then install its directory:

```sh
pnpm install
pnpm run build
```

For local development only, add the local directory `packages/chat-markdown-it` through **Plugins**, or use that absolute directory as the Plugin Manager target. Remove that local link before testing a registry install in the same profile; pnpm can leave its `node_modules` junction behind and report a misleading EPERM on reinstall. The plugin row is `chat-markdown-it`.

Remove the bundle to restore the built-in renderer.

## Shipped skill

The Host half registers a `chat-markdown` skill from [`skills/chat-markdown/SKILL.md`](skills/chat-markdown/SKILL.md) whenever the profile has a skill registry. Installing the bundle is enough: every session's skill catalog gains the capability note, with no local skill directory.

The note tells the model to render Markmap, Mermaid, KaTeX, callouts, `:::react`, and `:::demo` inline, and not to build a project, install Markmap packages, or screenshot for a chat-only request. Disabling the bundle removes the skill together with the renderer.

## Contract source

`packages/chat-client/src/contracts.ts` mirrors the DeepSeek Harness browser contracts this bundle reads (`conversation.chat.node` and its `assistant-step` payload) as shipped with dsh 0.4.0-rc.2. The package declares `engines.dsh: ^0.4.0-rc.2`; re-read `@deepseek-ai/dsh-client-ui-chat` and `@deepseek-ai/dsh-client-ui-slots` before widening that range.

