---
'dsh-chat-markdown-it': minor
---

Give demo components stable ids: `demo_check` now creates `<workspace>/<id>/`, returns the id, and compiles later calls through that id. `:::demo <id>` resolves the demo without relying on the message turn/step; absolute entry paths remain supported.
