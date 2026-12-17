# @dsh-plugins/chat-client

[English](README.md)

聊天 Markdown 插件的浏览器侧 UI 和 DSH 集成。

## 职责

- Cordis 浏览器入口（`apply`、`inject`）：注册样式表、字典、island 运行时和 `assistant-step` Slot cell
- 助手行渲染（`src/view/AssistantStepView.tsx`）和流式 Markdown 块
- island 挂载（`src/view/islands.tsx`）：在浏览器中转译 `::: react`，把 `::: demo` 挂载为 sandbox iframe
- 内联 React 转译器（`src/react-compiler.ts`）：懒加载 Sucrase/TSX 转换；只允许从 `react` 和 `react/jsx-runtime` 导入，`react-dom` 不可用
- Demo 外壳（`src/view/DemoShell.tsx`）：sandbox iframe、可选的高度/主题 postMessage 桥接，以及打开按钮；打开按钮会向 Host 查询 loopback demo 源，并通过可选的 `sidebarRight` 服务在 DSH 右侧边栏浏览器标签页中加载 `dist/index.html`
- 图表 UI：Markmap 节点形状、Level 折叠、全屏预览；Mermaid 缩放、拖动、全屏
- 所有从 VitePress 适配而来的样式，作用域限定在 `.dsh-mdit` 下
- 懒加载入口：`markmap-entry`、`mermaid-entry`、`react-compiler-entry`
- 预览入口（`@dsh-plugins/chat-client/preview`）：供调试工具使用的 `ChatMarkdownPreview`、chat-markdown-it locale 命名空间、island 运行时 helper 和 `setDemoSidebarRight`；它通过生产 `AssistantStepView` 渲染合成的 assistant 文本块

`src/index.ts` 是浏览器内核入口。DSH 的 `dsh.client` 清单声明在可安装的 `dsh-chat-markdown-it` 包中，而不是这个库中。

## 依赖关系

- `@dsh-plugins/mdit-render`：负责 Markdown、代码高亮和公式
- `@dsh-plugins/mdit-contracts`：负责 island 类型、页面运行时全局变量和翻译器类型
- React / ReactDOM 由页面作为外部模块提供
- Markmap 和 Mermaid 库只在各自的懒加载入口中按需引入

## 构建和测试

```sh
pnpm --filter @dsh-plugins/chat-client typecheck
pnpm --filter @dsh-plugins/chat-client test
pnpm --filter @dsh-plugins/chat-client build
```

Rollup 输出 `lib/index.js`、`lib/markmap-entry.js`、`lib/mermaid-entry.js`、`lib/react-compiler-entry.js`，类型声明输出到 `lib/*.d.ts`。测试位于 `test/`，与 `src/` 同级。
