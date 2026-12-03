# markdown-it chat renderer

This bundle replaces the Chat transcript's assistant renderer with a markdown-it pipeline.

## What you see

Assistant replies render through markdown-it instead of the built-in Micromark pipeline. Prose keeps headings, lists, GFM tables, strikethrough, task-list checkboxes, footnotes, blockquotes, and links, with Chinese-adjacent emphasis rendering correctly.

Fenced code is syntax highlighted (GitHub light and dark palettes) with a language label and a copy button. Tables can take keyboard focus when they overflow, and absolute links open in a separate tab.

Thinking blocks collapse into a disclosure row summarized by their first line. Durable images still resolve through the Chat view, and an interrupted reply keeps its stopped marker.

Streaming replies render incrementally: finished blocks are frozen as stable elements and only the growing tail re-parses on each new chunk, so a long reply stays responsive. A trailing unclosed code fence renders through the same code-block wrapper as a settled one.

Document styles follow the VitePress default theme, adapted to the application's light and dark palettes.

## Live components

A fenced block tagged `jsx` is a React component body, not source code: when the reply settles, the Host half compiles it and the page imports and mounts the result. The body may call the common React hooks and return JSX; it needs no imports. While the reply streams, the block stays empty.

This executes author code with the page's privileges. Use it only where the transcript's authors are trusted.
## What stays the same

Tool rows, user messages, turn actions, feedback controls, history paging, and the composer keep their built-in rendering. Only `assistant-step` rows change.

## Limitations

- TeX math, file mentions, and local-path image rewriting are not rendered.
- Syntax highlighting covers TypeScript, shell, JSON, Python, HTML, CSS, Markdown, YAML, and diff; other languages show as plain code.
- A streaming fenced block is re-rendered on every chunk, highlighting included.
- Reference-style links and footnotes whose definition sits above the streaming freeze boundary show literally until the reply settles.
- CRLF fence bodies and indented fence openings fall back to the ordinary tail parse.
- A jsx component mounts only after the reply settles, and it cannot import modules or receive props.
- Raw HTML is escaped, never rendered as markup.

## Turn it off

Disable the plugin row or remove the bundle. The built-in renderer is still registered underneath and takes over immediately.

