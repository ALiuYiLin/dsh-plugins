---
'dsh-chat-markdown-it': minor
---

Give demo components stable ids: `demo_check` now creates `<workspace>/<id>/`, returns the id, and compiles later calls through that id. `:::demo` resolves the id from the block body without relying on the message turn/step; absolute entry paths remain supported.
