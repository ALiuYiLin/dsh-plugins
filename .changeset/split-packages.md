---
'dsh-chat-markdown-it': patch
---

Split the internal implementation into focused workspace packages: `@dsh-plugins/mdit-render`, `@dsh-plugins/mdit-contracts`, `@dsh-plugins/chat-host`, and `@dsh-plugins/chat-client`. The installable DSH bundle keeps its existing package name and remains the single plugin entry.
