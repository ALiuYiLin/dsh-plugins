# markdown-it chat renderer

[中文](README.zh.md)

Replaces the Chat transcript's assistant renderer with a markdown-it pipeline. Every assistant row — streaming, settled, and interrupted — renders its prose and reasoning through markdown-it instead of the built-in Micromark parser and React element renderer.

## What changes

- Assistant prose and reasoning blocks render through markdown-it with raw HTML disabled.
- Streaming replies render incrementally: all but the trailing two top-level blocks freeze as stable React elements and only the source tail re-parses on each chunk.
- GFM tables, strikethrough, task lists, and footnotes; CJK-adjacent emphasis renders as strong text.
- Fenced code renders through one shared fence builder: Shiki highlighting with the GitHub light and dark themes, a language label, and a copy button.
- `::: react` author containers are compiled by the Host half into React components the page imports and mounts (see [Author components](#author-components)).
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
- Author components cannot import modules or take props: the container body is the module itself, and it is compiled separately for every settled row.

## Local files and images

- A Markdown link whose destination is a local file opens through Chat's file opener: `[open](./src/render/markdown.ts#L24)`, `[open](src/a.ts:24-30)`, and Windows paths keep their line suffix (`#L24`, `:24`, `:24:5`). URLs and fragment-only links stay ordinary links.
- A local image destination such as `![diagram](docs/diagram.png)` resolves through the authenticated `api/file` route, so a workspace image renders instead of a broken relative URL. Absolute and Windows drive paths work too; remote `http(s)`, `data:`, and protocol-relative sources are untouched.
- Relative image paths resolve against the workspace root (`cwd`). The built-in renderer uses the session's current directory when it differs from the root.
- A file link is inert when the Chat owner supplies no `openFile`.
## Author components and callouts

`::: react` carries an author module and renders its default export in place. It must not contain any `import` statement: the Host injects `React` and destructures a fixed set of names before compiling the body, and the module must end with `export default`:

````md
::: react
function Counter() {
  const [count, setCount] = useState(0)
  return <button onClick={() => setCount(count + 1)}>clicked {count} times</button>
}
export default Counter
:::
````

These names are available directly: `useState`, `useEffect`, `useLayoutEffect`, `useMemo`, `useRef`, `useCallback`, `useReducer`, `useContext`, `useId`, `useSyncExternalStore`, `useTransition`, `Fragment`, `createElement`, `createContext`, `forwardRef`, `memo`, and `lazy`. Every other React API must go through `React.xxx` (for example `React.useDeferredValue`, `React.Suspense`, `React.Children`, `React.cloneElement`). `react-dom` is not available, so `createPortal`, `createRoot`, `flushSync`, and `useFormStatus` cannot be used; for other npm packages, use `:::demo`.

Fenced code, including a block tagged `jsx`, remains ordinary code; use the `::: react` container for an author component.

`::: tip` — and `info`, `warning`, `danger`, `note`, `important`, `caution`, `details` — is a callout: its body is ordinary Markdown, rendered inside the Client half's card component with a localized title or the title written after the name (`::: tip Custom`). Any other name renders as a generic card.

How it runs:

- Each container renders as an inert island: a `react` island carries the author module, a callout island carries its rendered HTML plus title. Neither executes as page markup.
- When the row settles, the Client half posts a `react` module to `/dsh-markdown-it/compile` on the Host half and imports the compiled ES module, or mounts the callout card directly.
- The compiled module reads React from a page runtime the Client half installs, so author code needs no imports.
- Compiled modules live in Host memory for ten minutes; a page refresh recompiles from the message content.
- A streaming row keeps its islands empty, so a component never mounts against a partial body.
- A nested callout mounts its inner islands after the outer card commits.

**Security:** a `react` module executes with the page's privileges — it can reach `window`, `fetch`, and the DOM. Anything whose text enters the transcript (a model reply, a paste, a poisoned tool result) can therefore run code in the application. Use this renderer only where you accept that.
## Demo components

`:::demo` renders a component file instead of an inline module. The file lives under the profile's demo root — `<profile dir>/demo/<workspace>/<demo id>/` — so it stays out of the user's project and outside the installed package, and each demo gets a stable id:

````md
:::demo
d-1a2b3c4d
:::
````

- `demo_check`, a Host tool, creates a demo directory with a stable id and returns the id, directory, and workspace `package.json` location. Write the component there, add npm dependencies in the workspace `package.json`, install them, then call `demo_check` with that `id` and a relative `path` (for example `index.tsx`) to compile it with esbuild diagnostics.
- The Host bundles the entry with esbuild: relative imports, npm packages from the workspace's `node_modules`, CSS imports (injected as a `<style>`), and local images (inlined as data URLs) resolve at build time. `react` and `react/jsx-runtime` always come from the page runtime; `react-dom` is rejected.
- `:::demo` with the id on its own line resolves the id across workspace directories without relying on the message's turn or step. An absolute path under the demo root is also accepted in the same position.
- The page imports the finished ES module and mounts its default export once the row settles; a streaming row keeps the island empty.
- The demo card's toolbar opens the entry with the operating system's default application, copies its source, and toggles a highlighted source panel.
- `:::mermaid` containers render diagrams through a lazily served Mermaid module.
- `:::markmap` containers render mindmaps through a lazily served Markmap module.
- Inline/display TeX renders with KaTeX, with fonts served by the Host.
- Local file links open through Chat's file opener with line suffixes, and local image destinations resolve through the authenticated file route.

Demo code runs with the page's privileges, and a demo may import files and packages from its demo directory.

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
| `packages/mdit-contracts` | Shared island kinds, translator and compile/demo protocol types |
| `packages/mdit-render` | markdown-it pipeline, GFM/KaTeX/Shiki, incremental streaming and render env |
| `packages/chat-host` | Node-side Sucrase compile, esbuild demo bundling, routes and demo tool |
| `packages/chat-client` | Browser entry, React views, island mounting, Markmap/Mermaid runtimes and styles |
| `packages/chat-markdown-it` | DSH bundle manifest, patch, locales, docs, skill and thin Host/skill adapters |

Within `chat-client`, `src/index.ts` is the Cordis browser entry, `src/contracts.ts` holds the DSH browser contracts, `src/view/` holds the assistant row and styles, and `src/view/styles/` contains the VitePress sheets. The renderer tests live beside their sources in `mdit-render`; Host compiler tests live in `chat-host`.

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

Build the bundle, then install its directory:

```sh
pnpm install
pnpm run build
```

In DeepSeek Harness open **Plugins** and add the local directory `packages/chat-markdown-it`, or install it through the Plugin Manager tool with that absolute directory as the target. The plugin row is `chat-markdown-it`; the npm package is `dsh-chat-markdown-it`.

Remove the bundle to restore the built-in renderer.

## Shipped skill

The Host half registers a `chat-markdown` skill from [`skills/chat-markdown/SKILL.md`](skills/chat-markdown/SKILL.md) whenever the profile has a skill registry. Installing the bundle is enough: every session's skill catalog gains the capability note, with no local skill directory.

The note tells the model to render Markmap, Mermaid, KaTeX, callouts, `:::react`, and `:::demo` inline, and not to build a project, install Markmap packages, or screenshot for a chat-only request. Disabling the bundle removes the skill together with the renderer.

## Contract source

`packages/chat-client/src/contracts.ts` mirrors the DeepSeek Harness browser contracts this bundle reads (`conversation.chat.node` and its `assistant-step` payload) as shipped with dsh 0.3.0-rc.2. The package declares `engines.dsh: ^0.3.0-rc.2`; re-read `@deepseek-ai/dsh-client-ui-chat` and `@deepseek-ai/dsh-client-ui-slots` before widening that range.












