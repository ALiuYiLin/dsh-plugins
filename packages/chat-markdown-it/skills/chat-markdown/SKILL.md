---
name: chat-markdown
description: "Render Markmap mind maps, Mermaid diagrams, KaTeX math, callouts, React author components, and :::demo components directly inside the DeepSeek Harness chat. Use when the user asks for a mind map, project architecture, dependency map, flowchart, sequence/architecture diagram, formula, callout, interactive component, or says 使用 markmap / 思维导图 / 流程图 / 项目架构 in chat. Output the inline chat syntax directly; never create a project, HTML file, install markmap packages, or take a screenshot unless the user explicitly asks for a standalone artifact."
whenToUse: "User asks to show or explain something as a Markmap mind map, Mermaid diagram, KaTeX formula, callout, React/JSX component, or ECharts demo in the chat. Also for '使用 markmap 展示 Vue 标准项目架构' and similar. Not for requests for a downloadable image, HTML, PDF, or video."
---

# Chat Markdown rendering

## Decision rule

When the user wants to see a mind map, project architecture, dependency tree, flow, formula, callout, or interactive component **in the conversation**, render it inline with the syntax below.

Do **not** build a project, install `markmap-lib` / `markmap-view` / `markmap-cli`, write an HTML file, launch Chrome, or take a screenshot. The chat window renders the block itself; the user can screenshot it if they want an image.

Only create a standalone file or exportable artifact when the user explicitly asks for one: "导出 PNG", "生成 HTML", "给我一张图片", "放到文件里", "做个可下载的页面". A request to "show" or "output" something in chat is not such a request.

## Syntax

### Markmap mind map

Use only the `:::markmap` container:

:::markmap
# Root
## Branch
- leaf
:::

- Use for: 项目架构、目录结构、依赖关系、思维导图、知识树、方案对比、任务拆解.
- Headings and list items become nodes; no JavaScript, no build step.
- A fenced block tagged `markmap` is ordinary code, not a mindmap. Do not use it for a diagram.
- For "使用 markmap 展示 Vue 标准项目架构", output a `:::markmap` container whose branches are 技术栈 / 目录结构 / 数据流 / 路由 / 状态 / 构建. Do not create a Vue project.

### Mermaid diagrams

Use only the `:::mermaid` container:

:::mermaid
flowchart LR
  A[输入] --> B[处理] --> C[输出]
:::

- Use for flowcharts, sequence diagrams, state diagrams, ER diagrams, gantt charts, and architecture diagrams.
- A fenced block tagged `mermaid` is ordinary code, not a diagram. Do not use it for a diagram.
- No Mermaid CLI, no HTML, no screenshot.

### Math

- Inline: `$E=mc^2$`
- Display: `$$ ... $$`
- A fenced block tagged `math` is ordinary code, not a formula.
- No LaTeX build and no image export.

### Callouts

```markdown
::: tip 标题
正文仍然是普通 Markdown。
:::
```

- Kinds: `tip`, `info`, `warning`, `danger`, `note`, `important`, `caution`, `details`.
- Use for notes, warnings, summaries, and foldable details.

### Author components

```markdown
::: react
function Demo() {
  const [count, setCount] = useState(0)
  return <button onClick={() => setCount(count + 1)}>clicked {count} times</button>
}
export default Demo
:::
```

- Use only when the user asks for an interactive React demo.
- Use the `::: react` container only; a fenced block tagged `jsx` is ordinary code, not a component.
- **Do not write any `import` statement.** The Host injects `const React = __runtime.React`; importing or redeclaring `React` causes `Identifier 'React' has already been declared`.
- Bare names available directly: `useState`, `useEffect`, `useLayoutEffect`, `useMemo`, `useRef`, `useCallback`, `useReducer`, `useContext`, `useId`, `useSyncExternalStore`, `useTransition`, `Fragment`, `createElement`, `createContext`, `forwardRef`, `memo`, `lazy`.
- For any other React API use `React.xxx`, for example `React.useDeferredValue`, `React.useOptimistic`, `React.Suspense`, `React.Children`, `React.cloneElement`. Do not write `<Suspense>` without first taking `Suspense` from `React`.
- `react-dom` is not available: no `createPortal`, `createRoot`, `flushSync`, or `useFormStatus`. Use `:::demo` only for other npm packages; it also rejects `react-dom`.
- The module must end with `export default`; it cannot receive props and mounts only after the reply settles.
- Do not use for a static mind map, diagram, or formula.

### Demo components

- Use `:::demo` with one entry file under the demo root when the component genuinely needs npm packages or a real bundle (for example ECharts).
- Call `demo_check` without a path. It creates a stable demo directory and returns its `id` and `dir`; write one entry there, not a standalone project.
- Compile with `demo_check` by passing that `id` and a relative `path` such as `index.tsx`; the same id works across later steps and turns.
- Render the result as a `:::demo` block with the id on its own line:
  ```markdown
  :::demo
  d-1a2b3c4d
  :::
  ```
  Do not put the id on the opening line; that line is for an optional description, and the demo path comes from the block body.
- Do not construct a demo path yourself; do not depend on the message's turn or step.
- Do not use `demo_check` for Markmap, Mermaid, KaTeX, callouts, or plain Markdown.

## What not to do

- Do not install `markmap-lib`, `markmap-view`, `markmap-cli`, `mermaid`, or `echarts` in the user's workspace for an inline diagram.
- Do not create `markmap-build/`, `*.html`, `*.png`, or run Chrome / Playwright / jsdom for a chat rendering request.
- Do not use a `mermaid` or `markmap` fence for a diagram; fenced blocks are code. Use the matching `:::` container.
- Do not use a `jsx` fence for an author component; use the `::: react` container.
- Do not use a `math` fence for a formula; use `$...$` or `$$...$$`.
- Do not create a `.md` file and present it as the answer; put the `:::markmap` container in the reply. Do not call `present` for an inline mind map.
- Do not route a chat-only Markmap or Mermaid request to `archify`, `drawio-skill`, or another standalone-artifact skill.
- Do not call `demo_check` for a Markmap or Mermaid request.
- Do not answer a Markmap request with only a file link; put the `:::markmap` container in the reply.

## If the renderer is unavailable

If the raw `:::mermaid` / `:::markmap` container appears as text, the chat-markdown-it renderer is disabled. Say so and ask whether the user wants a standalone artifact; do not silently substitute a project build.
