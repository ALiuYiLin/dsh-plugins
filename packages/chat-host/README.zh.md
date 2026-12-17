# @dsh-plugins/chat-host

[English](README.md)

聊天 Markdown 插件的 Node 侧静态服务。Demo 是构建产物为 `dist/index.html` 的文件夹；这个包把 demo 提供给 sandbox iframe，并提供浏览器端懒加载模块。它不编译、打包或打开 demo 站点。

## 职责

- `createDemoId`：生成稳定的 `d-<hex>` id
- `createRequestDir`：创建 `<demoRoot>/<workspace>/<id>/`
- `resolveDemoEntry` / `resolveDemoAsset`：跨工作区按稳定 id 解析 `dist/index.html` 或 demo 文件夹里的任意资源（空资源路径默认指向 `dist/index.html`）
- `registerIslandRoutes`：
  - `GET /dsh-markdown-it/demo/<id>/...`：静态 demo 文件和相对资源，预览入口为 `dist/index.html`
  - `GET /dsh-markdown-it/demo-origin`：公布供 DSH 右侧边栏 Browser 标签使用的 loopback 临时静态源
  - `GET /dsh-markdown-it/mermaid.js`、`/markmap.js`、`/react-compiler.js`：懒加载的浏览器模块
  - `GET /dsh-markdown-it/katex/fonts/...`：KaTeX 字体
- `createDemoCheckTool`：准备稳定 demo 目录并验证 `dist/index.html` 是否存在

这个包只运行在 Node 侧。它不再依赖 esbuild 或 Sucrase；静态 demo 文件由 demo 作者自己的工具链构建。

DSH 的主 HTTP API 会拒绝来自桌面应用源的跨站导航（`Sec-Fetch-Site: cross-site` / 不透明 `Origin`），包括匿名路由。因此 `registerIslandRoutes` 还会启动一个仅绑定 `127.0.0.1` 临时端口的只读静态 demo 服务器；Client 通过描述路由取得该源，并在 DSH 侧边栏浏览器中打开 `dist/index.html`。该服务器不提供任何 DSH API，也不接受写方法。

## 构建和测试

```sh
pnpm --filter @dsh-plugins/chat-host typecheck
pnpm --filter @dsh-plugins/chat-host test
pnpm --filter @dsh-plugins/chat-host build
```

Rollup 输出 `lib/index.js`，类型声明输出到 `lib/*.d.ts`。测试位于 `test/`，与 `src/` 同级。

## 与 DSH 适配层的关系

这个包导出 Host 服务和路由注册函数。可安装的 `dsh-chat-markdown-it` 包保留薄薄的 DSH `apply(ctx)` 适配层，并注册随包附带的 skill 以及 `dsh.bundle` / `dsh.client` 清单。
