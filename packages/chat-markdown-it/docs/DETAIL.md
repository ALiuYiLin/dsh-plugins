# markdown-it chat renderer

This bundle replaces the Chat transcript's assistant renderer with a markdown-it pipeline.

## What you see

Assistant replies render through markdown-it instead of the built-in Micromark pipeline. Prose keeps headings, lists, tables, strikethrough, inline code, fenced code, blockquotes, and links. Thinking blocks collapse into a disclosure row summarized by their first line. Durable images still resolve through the Chat view, and an interrupted reply keeps its stopped marker.

Streaming replies render incrementally: finished blocks are frozen as stable elements and only the growing tail re-parses on each new chunk, so a long reply stays responsive. A trailing unclosed code fence escapes only the lines that just completed.

## What stays the same

Tool rows, user messages, turn actions, feedback controls, history paging, and the composer keep their built-in rendering. Only `assistant-step` rows change.

## Limitations

- TeX math and syntax highlighting are not rendered; fenced code shows as plain code.
- Reference-style links and footnotes whose definition sits above the streaming freeze boundary show literally until the reply settles.
- CRLF fence bodies and indented fence openings fall back to the ordinary tail parse.
- File mentions and local-path image rewriting from the built-in renderer are absent.
- Raw HTML is escaped, never rendered as markup.

## Turn it off

Disable the plugin row or remove the bundle. The built-in renderer is still registered underneath and takes over immediately.
