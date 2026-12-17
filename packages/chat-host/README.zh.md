# @dsh-plugins/chat-host

[English](README.md)

聊天 Markdown 插件的 Node 侧编译和 Demo 服务。它负责把内联 `::: react` 源码编译成模块、把 `::: demo` 入口文件打包成模块；浏览器只导入得到的模块 URL。

## 职责

- `compileModule`：校验显式的 React import，用 esbuild automatic JSX 转换 TSX，并包装成 ESM 外观；其中的 `require` 桥接读取页面 React 运行时
- `buildDemo`：用 esbuild 打包 demo 入口，支持相对导入、npm 包、CSS 和本地图片
- `resolveDemoEntry`：跨工作区解析稳定 demo id，同时保留旧的 turn/step 相对路径兼容
- `createDemoId`：生成稳定的 `d-<hex>` id
- `registerIslandRoutes`：注册 `/dsh-markdown-it/compile`、`/demo`、`/open`、`/module/*`、Mermaid/Markmap 和 KaTeX 字体路由
- `createDemoCheckTool`：构造面向模型的 `demo_check` 工具定义
- `openWithDefaultApp`（内部）：用系统默认应用打开 demo

这个包只运行在 Node 侧。它使用 `esbuild` 做 TSX/JSX 转换和 import 分析；内联组件只允许导入 `react` 和 `react/jsx-runtime`。不包含任何 React 视图代码。作者模块现在是标准 ESM：显式导入 React 和 hooks，不再注入 hook 名字。

## 构建和测试

```sh
pnpm --filter @dsh-plugins/chat-host typecheck
pnpm --filter @dsh-plugins/chat-host test
pnpm --filter @dsh-plugins/chat-host build
```

Rollup 输出 `lib/index.js`，类型声明输出到 `lib/*.d.ts`。测试位于 `test/`，与 `src/` 同级。

## 与 DSH 适配层的关系

这个包导出 Host 服务和路由注册函数。可安装的 `dsh-chat-markdown-it` 包保留薄薄的 DSH `apply(ctx)` 适配层，并注册随包附带的 skill 以及 `dsh.bundle` / `dsh.client` 清单。
