---
'dsh-chat-markdown-it': minor
---

Ship the `chat-markdown` skill with the bundle so every installation advertises the renderer's Markmap, Mermaid, KaTeX, callout, author-component, and demo syntax. The skill tells the model to render those blocks inline instead of building a project or taking screenshots for a chat-only request.

Make diagrams and author components container-only, and reserve fenced code for code: `:::mermaid`, `:::markmap`, and `::: react` render the special blocks; fenced blocks tagged `mermaid`, `markmap`, `jsx`, or `math` remain ordinary code. Math renders only from `$...$` and `$$...$$`.
