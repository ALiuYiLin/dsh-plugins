# dsh-chat-devtools

[中文](README.zh.md)

An independent DSH debug bundle for `dsh-chat-markdown-it`. It replays local Markdown fixture files through the real chat Markdown row without calling a model.

## Usage

Put any `*.md` files in [fixtures](fixtures/). Files are read again on every command, so you can add or edit a fixture without rebuilding the plugin. Files are sorted naturally by name (`01-*`, `02-*`, ...); their Markdown is passed through unchanged.

```text
/chat-dev              # play all fixtures, one row after another
/chat-dev list         # list the available fixture files
/chat-dev 03-mermaid   # play one fixture (the .md suffix is optional)
/chat-dev 03-mermaid 05-react
/chat-dev stop         # stop the current playback
```

The command result is a custom `conversation.chat.commandview` card. Each fixture is rendered with the production `AssistantStepView` from `@dsh-plugins/chat-client/preview`, so Markdown, code highlighting, Mermaid, Markmap, KaTeX, callouts, `::: react`, and `:::demo` use the same chat renderer as normal assistant replies.

The Host command never creates an assistant message or starts an LLM request. The Client renders the fixtures in isolated preview rows inside the command card. This tests the `chat-markdown-it` renderer and island bridge, but not DSH's own `assistant/message` event projection.

### Built-in demo fixtures

Two Markdown fixtures exercise `:::demo`:

- `06-demo-basic.md` → `d-chatdevbasic`
- `07-demo-protocol.md` → `d-chatdevprotocol`

The corresponding static sites live in [demo-fixtures](demo-fixtures/). When a play command runs, the Host copies each package-owned site to `<profile>/demo/chat-devtools/<id>/` so the normal `chat-markdown-it` demo resolver finds `<id>/dist/index.html`. Directories written by this plugin carry a `.chat-devtools-fixture` marker and are refreshed on every play; a non-empty directory without the marker is never overwritten, and the command reports a demo id conflict instead. `list` and `stop` do not provision demos.

The basic demo checks HTML/CSS/ES-module loading, the default iframe height and an interactive counter. The protocol demo checks `dsh-demo:ready`, `dsh-demo:resize`, `dsh-demo:theme` and that parent-DOM/localStorage access is blocked by the sandbox. The preview client supplies the preview copy's `sidebarRight` service, so a previewed demo's **Open in sidebar** button also opens the loopback demo origin in DSH's right-Sidebar Browser tab.

## Requirements

- DSH `^0.3.0-rc.2`
- `dsh-chat-markdown-it` installed and enabled for the actual chat styles and island runtime; the preview exports the runtime helper, but the chat renderer supplies its Markdown styles and lazy script routes.
- A `:::demo` fixture works when its id exists in the profile's demo root; keep such environment-specific fixtures local. The bundled fixtures avoid hard-coded demo ids.

## Layout

- `src/index.ts` — Host command and the same-origin fixture descriptor route
- `src/fixtures.ts` — Markdown fixture discovery and selection
- `src/demo-fixtures.ts` — idempotent provisioning of bundled demo sites
- `src/client.tsx` — keyed commandview and sequential playback
- `src/contracts.ts` — shared payload/selection helpers
- `fixtures/` — versioned Markdown test cases
- `test/` — fixture and command tests beside `src/`

## Build and test

```sh
pnpm --filter dsh-chat-devtools typecheck
pnpm --filter dsh-chat-devtools test
pnpm --filter dsh-chat-devtools build
```

The Client module imports `@dsh-plugins/chat-client/preview`, so build `chat-client` first when working from a clean checkout.

## Security

This is a local development tool. The fixture route is same-origin and anonymous like the other chat-markdown-it asset routes; it only serves `.md` files from this package's `fixtures/` directory and is still subject to DSH's API origin fence. Do not put credentials or private material in bundled fixtures.
