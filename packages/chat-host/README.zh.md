# @dsh-plugins/chat-host

[English](README.md)

聊天 Markdown 插件的 Node 侧静态服务。Demo 是带 `index.html` 的普通静态文件夹；这个包把 demo 提供给 sandbox iframe，并提供浏览器端懒加载模块。它不编译或打包 demo 站点。

## 职责

- `createDemoId`：生成稳定的 `d-<hex>` id
- `createRequestDir`：创建 `<demoRoot>/<workspace>/<id>/`
- `resolveDemoEntry` / `resolveDemoAsset`：跨工作区按稳定 id 解析 `index.html` 或 demo 文件夹里的任意资源
- `registerIslandRoutes`：
  - `GET /dsh-markdown-it/demo/<id>/...`：静态 demo 文件和相对资源
  - `POST /dsh-markdown-it/open`：用系统默认应用打开 demo 的 `index.html`
  - `GET /dsh-markdown-it/mermaid.js`、`/markmap.js`、`/react-compiler.js`：懒加载的浏览器模块
  - `GET /dsh-markdown-it/katex/fonts/...`：KaTeX 字体
- `createDemoCheckTool`：准备稳定 demo 目录并验证 `index.html` 是否存在

这个包只运行在 Node 侧。它不再依赖 esbuild 或 Sucrase；静态 demo 文件由 demo 作者自己的工具链构建。

## 构建和测试

```sh
pnpm --filter @dsh-plugins/chat-host typecheck
pnpm --filter @dsh-plugins/chat-host test
pnpm --filter @dsh-plugins/chat-host build
```

Rollup 输出 `lib/index.js`，类型声明输出到 `lib/*.d.ts`。测试位于 `test/`，与 `src/` 同级。

## 与 DSH 适配层的关系

这个包导出 Host 服务和路由注册函数。可安装的 `dsh-chat-markdown-it` 包保留薄薄的 DSH `apply(ctx)` 适配层，并注册随包附带的 skill 以及 `dsh.bundle` / `dsh.client` 清单。
