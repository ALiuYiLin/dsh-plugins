---
'dsh-chat-markdown-it': minor
---

`:::react` now uses standard ESM imports: authors explicitly import React and hooks. The Host validates imports, uses esbuild automatic JSX and bridges `react` / `react/jsx-runtime` to the page's existing React instance. There is no injected hook whitelist and no compatibility fallback for old import-less author components; npm packages and relative files remain `:::demo`.
