---
'dsh-chat-markdown-it': minor
---

Render `:::demo` as a static HTML site in a sandboxed iframe and move inline `:::react` TSX transpilation to the browser. Demos now provide their own `index.html` and assets; `demo_check` prepares/validates folders instead of bundling, and the Host keeps only static routes and lazy script serving.
