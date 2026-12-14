# markdown-it chat renderer

This bundle replaces the Chat transcript's assistant renderer with a markdown-it pipeline.

## What you see

Assistant replies render through markdown-it instead of the built-in Micromark pipeline. Prose keeps headings, lists, GFM tables, strikethrough, task-list checkboxes, footnotes, blockquotes, and links, with Chinese-adjacent emphasis rendering correctly.

Fenced code is syntax highlighted (GitHub light and dark palettes) with a language label and a copy button. Tables can take keyboard focus when they overflow, and absolute links open in a separate tab.

Thinking blocks collapse into a disclosure row summarized by their first line. Durable images still resolve through the Chat view, and an interrupted reply keeps its stopped marker.

Streaming replies render incrementally: finished blocks are frozen as stable elements and only the growing tail re-parses on each new chunk, so a long reply stays responsive. A trailing unclosed code fence renders through the same code-block wrapper as a settled one.

Document styles follow the VitePress default theme, adapted to the application's light and dark palettes.

## Local files and images

Local Markdown links become file links with an optional line, opened through Chat's openFile; local image destinations resolve through the authenticated pi/file route, with relative paths resolved against the workspace root.

## Math

Inline `$...$` and display `$$...$$` render with KaTeX synchronously; fonts come from the Host's `lib/assets/katex/fonts`, invalid formulas show error text, and assistive MathML stays in the HTML. A fence tagged `math` is ordinary code.

## Markmap mindmaps

:::markmap containers render a lazily loaded Markmap mindmap (lib/markmap.js), with pan/zoom/fold, a toolbar with zoom/fit/expand and a Level menu, a Classic/Cards/Minimal node-shape selector, a fullscreen preview, and light/dark theme support. A `markmap` fence is ordinary code. The container syntax and runtime are ported from @mdit-react/markmap.

## Mermaid diagrams

The `:::mermaid` container renders a diagram card. Mermaid itself is a separate ES module served by the Host and imported on the first diagram; the card follows the light/dark theme and supports zoom, pan, reset, and fullscreen. A `mermaid` fence is ordinary code. A diagram Mermaid cannot parse shows its error inside the card.

## Live components

`::: react` carries an author module; its default export renders in place once the reply settles. It must not contain `import` statements: the Host injects `React` plus a fixed set of common hooks and helpers, and the module must end with `export default`. Those injected names can be used bare; other React APIs must use `React.xxx`. `react-dom` APIs are not available.

`::: tip` — and `info`, `warning`, `danger`, `note`, `important`, `caution`, `details` — renders as a callout card whose body is ordinary Markdown, with a localized title or one written after the name. Any other name renders as a generic card. Fenced code, including a block tagged `jsx`, remains ordinary code.

`:::demo` takes a stable demo id instead of source: `demo_check` creates the component under the plugin's demo root (`<plugin dir>/demo/<workspace>/<id>/`) and returns the id, directory, and workspace package location. The Host bundles it with esbuild, so relative imports, workspace npm packages, CSS, and local images resolve at build time. `demo_check` prepares that directory, accepts the id plus a relative entry path for compiling, and returns diagnostics; render the entry with a `:::demo` block with the id on its own line. Absolute entry paths under the demo root are also accepted.

Demo code executes with the page's privileges. Use it only where the transcript's authors are trusted.
## What stays the same

Tool rows, user messages, turn actions, feedback controls, history paging, and the composer keep their built-in rendering. Only `assistant-step` rows change.

## Limitations

- TeX math, file mentions, and local-path image rewriting are not rendered.
- Syntax highlighting covers TypeScript, shell, JSON, Python, HTML, CSS, Markdown, YAML, and diff; other languages show as plain code.
- A streaming fenced block is re-rendered on every chunk, highlighting included.
- Reference-style links and footnotes whose definition sits above the streaming freeze boundary show literally until the reply settles.
- CRLF fence bodies and indented fence openings fall back to the ordinary tail parse.
- A `::: react` component mounts only after the reply settles, and it cannot import modules or receive props.
- Raw HTML is escaped, never rendered as markup.

## Turn it off

Disable the plugin row or remove the bundle. The built-in renderer is still registered underneath and takes over immediately.









