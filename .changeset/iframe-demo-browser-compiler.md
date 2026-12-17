---
'dsh-chat-markdown-it': minor
---

Render `:::demo` as a static HTML site in a sandboxed iframe and move inline `:::react` TSX transpilation to the browser. Demos now build their own output at `dist/index.html` with assets under `dist/`; `demo_check` prepares/validates folders instead of bundling, and the Host keeps only static routes, lazy script serving and an ephemeral loopback-only static origin. The demo card's Open action loads the built entry on that origin in DSH's right-Sidebar Browser tab instead of the operating system default application.
