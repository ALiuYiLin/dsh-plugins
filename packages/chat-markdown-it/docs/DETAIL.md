# markdown-it chat renderer

This bundle replaces the Chat transcript's assistant renderer with a markdown-it pipeline.

## What you see

Assistant replies render through markdown-it instead of the built-in Micromark pipeline. Prose keeps headings, lists, tables, strikethrough, inline code, fenced code, blockquotes, and links. Thinking blocks collapse into a disclosure row summarized by their first line. Durable images still resolve through the Chat view, and an interrupted reply keeps its stopped marker.

## What stays the same

Tool rows, user messages, turn actions, feedback controls, history paging, and the composer keep their built-in rendering. Only `assistant-step` rows change.

## Limitations

- TeX math and syntax highlighting are not rendered; fenced code shows as plain code.
- Streaming re-renders the whole reply on each chunk instead of freezing parsed blocks.
- File mentions and local-path image rewriting from the built-in renderer are absent.
- Raw HTML is escaped, never rendered as markup.

## Turn it off

Disable the plugin row or remove the bundle. The built-in renderer is still registered underneath and takes over immediately.
