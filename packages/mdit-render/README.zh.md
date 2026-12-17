# @dsh-plugins/mdit-render

[English](README.md)

用 `markdown-it` 把 Markdown 渲染成 HTML 或块结构。这是聊天 Markdown 插件的纯渲染核心，不导入 React、DOM、Node 内置模块或 DSH 服务。

## 功能

- GFM 表格、任务列表、脚注、删除线和 CJK 友好强调
- 通过共享围栏渲染器使用 Shiki 代码高亮
- KaTeX 行内 `$...$` 和块级 `$$...$$` 公式；`math` 围栏仍然是代码
- 本地文件链接、工作区图片解析以及链接/图片的 env 钩子
- 把 `:::` 容器输出为惰性 island 占位标记，支持 `react`、`demo`、`mermaid`、`markmap`
- 增量渲染：冻结已经完成的顶层块，只重新解析尾部变化

## 公共 API

```ts
import {
  renderMarkdown,
  IncrementalMarkdownRenderer,
  renderFenceHtml,
  type MarkdownEnv,
} from '@dsh-plugins/mdit-render'

const html = renderMarkdown('# Hello', { copyLabel: '复制' })
const frame = new IncrementalMarkdownRenderer().render(source, env)
```

主要导出：

- `renderMarkdown(source, env)`
- `IncrementalMarkdownRenderer`
- `RenderedBlock`、`IncrementalFrame`
- `MarkdownEnv`
- `renderFenceHtml`、`DEFAULT_FENCE_LABELS`
- `renderIslandMarkup`
- `demoLabel`、`setDemoTranslator`

也导出共享的 `markdown` 解析器实例，供高级用法直接使用。

## 构建和测试

```sh
pnpm --filter @dsh-plugins/mdit-render typecheck
pnpm --filter @dsh-plugins/mdit-render test
pnpm --filter @dsh-plugins/mdit-render build
```

Rollup 输出 `lib/index.js`，类型声明输出到 `lib/*.d.ts`。测试位于 `test/`，与 `src/` 同级。
