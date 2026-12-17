# dsh-chat-devtools

[English](README.md)

独立的 DSH 调试插件，用于调试 `dsh-chat-markdown-it`。它把本地 Markdown 测试文件逐条交给真实聊天 Markdown 行渲染，不调用模型。

## 使用

把任意 `*.md` 文件放进 [fixtures](fixtures/)。每次执行命令都会重新读取，增删改 fixture 不需要重新构建插件。文件按名称自然排序（`01-*`、`02-*`、……），Markdown 内容原样传入。

```text
/chat-dev              # 按顺序播放全部 fixtures，一条接一条
/chat-dev list         # 列出 fixtures
/chat-dev 03-mermaid   # 只播放一个 fixture（.md 后缀可省略）
/chat-dev 03-mermaid 05-react
/chat-dev stop         # 停止当前播放
```

命令结果使用自定义 `conversation.chat.commandview` 卡片。每个 fixture 都由 `@dsh-plugins/chat-client/preview` 导出的生产 `AssistantStepView` 渲染，因此 Markdown、代码高亮、Mermaid、Markmap、KaTeX、callout、`::: react` 和 `:::demo` 走的是同一个聊天渲染器。

Host 命令从不创建 assistant message，也不会发起 LLM 请求。Client 在命令卡片内逐条渲染预览行。它测试 `chat-markdown-it` 的渲染器和 island 桥接，但不测试 DSH 自身的 `assistant/message` 事件装配。

### 内置 demo fixtures

两个 Markdown fixture 用来测试 `:::demo`：

- `06-demo-basic.md` → `d-chatdevbasic`
- `07-demo-protocol.md` → `d-chatdevprotocol`

对应的静态站点位于 [demo-fixtures](demo-fixtures/)。执行播放命令时，Host 会把这些包内站点复制到 `<profile>/demo/chat-devtools/<id>/`，让正常的 `chat-markdown-it` demo 解析器找到 `<id>/dist/index.html`。插件写入的目录带有 `.chat-devtools-fixture` 标记，每次播放都会刷新；没有标记的非空目录不会被覆盖，命令会报告 demo id 冲突。`list` 和 `stop` 不执行复制。

基础 demo 验证 HTML/CSS/ES module 加载、默认 iframe 高度和交互按钮；协议 demo 验证 `dsh-demo:ready`、`dsh-demo:resize`、`dsh-demo:theme`，以及 sandbox 会阻止父页面 DOM 和 localStorage 访问。预览 Client 也会把 `sidebarRight` 服务注入预览副本，所以预览里的“在侧边栏中打开”按钮同样会在 DSH 右侧边栏 Browser 中打开 loopback demo 源。

## 依赖

- DSH `^0.3.0-rc.2`
- 已安装并启用 `dsh-chat-markdown-it`，以获得聊天样式和 island 运行时；preview 会导出运行时 helper，但 Markdown 样式和懒加载脚本路由由聊天渲染器提供。
- 只有当 id 存在于 profile 的 demo 根目录时，`:::demo` fixture 才能工作；这类依赖环境的 fixture 建议只放在本地。包内 fixtures 不硬编码 demo id。

## 结构

- `src/index.ts`：Host command 和同源 fixture 描述路由
- `src/fixtures.ts`：读取与选择 Markdown fixtures
- `src/demo-fixtures.ts`：幂等复制内置 demo 站点
- `src/client.tsx`：keyed commandview 和顺序播放
- `src/contracts.ts`：共享 payload / 选择参数解析
- `fixtures/`：纳入版本控制的 Markdown 测试样例
- `test/`：位于 `src/` 同级的测试

## 构建与测试

```sh
pnpm --filter dsh-chat-devtools typecheck
pnpm --filter dsh-chat-devtools test
pnpm --filter dsh-chat-devtools build
```

Client 模块依赖 `@dsh-plugins/chat-client/preview`，干净 checkout 下先构建 `chat-client`。

## 安全

这是一个本地开发工具。fixture 路由和 chat-markdown-it 的其他资源路由一样是同源 anonymous 路由，只提供本包 `fixtures/` 目录下的 `.md` 文件，并仍然受 DSH API origin fence 约束。不要把凭据或私密内容放进随包 fixtures。
