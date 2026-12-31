# markdown-it 聊天渲染器

[English](README.md)

用 markdown-it 管道替换聊天记录中的助手回复渲染器。流式、已结束和已中断的助手行，都通过 markdown-it 渲染正文和思考过程，而不是内置的 Micromark 解析器和 React 元素渲染器。

## 改变了什么

- 助手正文和思考过程通过 markdown-it 渲染，原始 HTML 关闭。
- 流式回复增量渲染：除末尾两个顶层块外，其余块冻结为稳定的 React 元素，只在每个 chunk 到来时重新解析尾部。
- 支持 GFM 表格、删除线、任务列表、脚注；CJK 相邻强调会正确渲染为强调文本。
- 代码围栏走统一围栏构建器：Shiki 高亮、GitHub 浅色/深色主题、语言标签和复制按钮。
- `::: react` 作者容器由浏览器端懒加载的转译器处理，并挂载为 React 组件（见[作者组件](#作者组件与提示块)）。
- 表格带 `tabindex="0"`，溢出时可用键盘滚动；绝对 HTTP(S) 链接带 `target="_blank"` 和 `rel="noreferrer noopener"`。
- 思考块变成折叠行，摘要取块的第一行。
- 持久图片块通过 Chat 视图的授权图片加载器解析。
- 中断的回复保留“已停止”标记。
- 文档样式从 VitePress 默认主题移植（`styles/`），`.vp-doc` 改名为 `.dsh-mdit`，保留主题调色板；只清零页面壳的布局偏移，并用应用字体栈替代 webfont。

替换方式是 Slot cell 覆盖：bundle 以优先级 `-1` 注册 `conversation.chat.node` 这个 keyed Slot 的 `assistant-step` key；Slot 注册表将这种用法记录为有意的呈现层替换。内置渲染器仍注册在下面，所以禁用或移除 bundle 会恢复它，不需要重启或重建。

## 不替换什么

- 工具调用、文件读取、diff 和其他工具行来自各自的 Chat 节点，保持不变。
- 用户消息、回合操作、反馈控件和输入框不受影响。
- 内置管道的文件提及不会出现。
- 语法高亮覆盖有限语法集（TypeScript、shell、JSON、Python、HTML、CSS、Markdown、YAML、diff）；其他语言按纯文本转义代码渲染，因为 bundle 不包含按需语法分块。
- 流式围栏的正文在每个 chunk 都会重建，包括高亮；冻结的正文块仍只重新解析尾部。
- 引用式链接和脚注需全文解析，所以定义位于流式冻结边界上方时，在回复结束前会显示为字面量，结束后由完整渲染替换。
- CRLF 围栏正文或缩进的围栏起始行会退回普通尾部解析，而不是围栏快路径。
- 作者组件只能 import `react` 和 `react/jsx-runtime`；npm 包和相对文件请使用 `:::demo`。它不能接收 props，每个结束的回复行会在浏览器里单独转译自己的模块。

## 本地文件和图片

- 指向本地文件的 Markdown 链接通过 Chat 的文件打开器打开：`[打开](./src/render/markdown.ts#L24)`、`[打开](src/a.ts:24-30)`；Windows 路径也保留行号后缀（`#L24`、`:24`、`:24:5`）。URL 和仅锚点链接保持普通链接。
- 本地图片目标（例如 `![图示](docs/diagram.png)`）通过鉴权的 `api/file` 路由解析，工作区图片能够显示，而不是坏掉的相对 URL。绝对路径和 Windows 盘符路径也可用；远程 `http(s)`、`data:` 和协议相对地址不变。
- 相对图片路径相对工作区根目录（`cwd`）解析；当前目录与根目录不同时，内置渲染器使用会话当前目录。
- Chat owner 没有提供 `openFile` 时，文件链接保持惰性。

## 作者组件与提示块

`::: react` 携带一个标准 ESM/TSX 模块，并在原位渲染它的默认导出。作者需要显式 import React 和 hooks；模块必须以 `export default` 结束：

````md
::: react
import React, { useState } from 'react'
function Counter() {
  const [count, setCount] = useState(0)
  return <button onClick={() => setCount(count + 1)}>点击了 {count} 次</button>
}
export default Counter
:::
````

浏览器懒加载基于 Sucrase 的转译器，用 automatic JSX runtime 转换 TSX，然后把结果包装进一个 ESM 外观；其中的 `require` 桥接只把 `react` 和 `react/jsx-runtime` 解析到页面已有的 React 实例。这样能保持只有一份 React，所有 React 导出都可以通过普通 import 使用，不需要注入 hooks 白名单。`react-dom` 不可用，所以 `createPortal`、`createRoot`、`flushSync`、`useFormStatus` 不能用；需要 npm 包或相对文件时请用 `:::demo`。

代码围栏（包括带 `jsx` 标记的块）仍然是普通代码；作者组件必须用 `::: react` 容器。

`::: tip` 以及 `info`、`warning`、`danger`、`note`、`important`、`caution`、`details` 是提示块：正文是普通 Markdown，渲染在 Client 侧的卡片组件里，标题可本地化，也可在名字后面自定义（`::: tip 自定义`）。其他未知名字会渲染成通用卡片。

运行方式：

- 每个容器渲染为惰性 island：`react` island 携带作者模块，提示块 island 携带渲染后的 HTML 和标题。它们都不会作为页面标记执行。
- 回复结束后，Client 侧加载懒加载的浏览器转译器，转换 `react` island 正文，并导入生成的 Blob 模块；提示块则直接挂载卡片。
- 转换后的模块通过 `require` 桥接导入 React 和 hooks，桥接读取 Client 侧安装的页面运行时。
- 内联模块只存在于当前挂载的行；页面刷新后从消息内容重新转译。不再有 Host `/compile` 路由或模块缓存。
- 流式回复中的 island 保持为空，因此组件不会在正文不完整时挂载。
- 嵌套提示块在外层卡片提交后挂载内部 island。

**安全：** `react` 模块以页面权限运行——它可以访问 `window`、`fetch` 和 DOM。任何进入聊天记录的文本（模型回复、粘贴内容、被污染的工具结果）因此都可能运行应用代码。请只在接受这一点的场景中使用该渲染器。

## Demo 站点

`:::demo` 在 sandbox iframe 中渲染一个自包含的静态站点。文件夹位于 profile 的 demo 根目录下——`<profile dir>/demo/<workspace>/<demo id>/`——因此不会进入用户项目，也不在安装包内，每个 demo 都有稳定 id：

````md
:::demo
d-1a2b3c4d
:::
````

- `demo_check` 是 Host 工具，会创建带稳定 id 的 demo 目录，并返回 id 和目录。用你自己的工具链在那里构建站点——可以创建 `package.json`、用 pnpm/npm（或其他包管理器）安装依赖并运行项目构建；构建产物必须是 `dist/index.html`，它引用的所有资源都放在 `dist/` 下（推荐相对 URL）。工具不负责编译、打包或安装依赖。
- 构建完成后调用 `demo_check`，传入该 `id` 和 `path: "dist/index.html"` 来验证；它只检查文件存在并返回可直接使用的 `:::demo` 块。
- Host 把整个 demo 目录通过 `/dsh-markdown-it/demo/<id>/...` 作为静态文件提供，预览入口是 `dist/index.html`。没有 esbuild demo 打包器、npm 依赖解析、React 运行时 shim 或 3 MiB bundle 限制。
- 为了“打开”按钮，Host 还会在一个临时端口启动一个仅监听 loopback 的小型静态服务器，并通过 `/dsh-markdown-it/demo-origin` 公布地址。DSH 的 Browser 标签页是独立的 webview：从桌面应用的 `dsh-app://app` 源导航到 DSH API 端口属于跨站请求，Host 的 API 源围栏会正确拒绝。这个专用源只提供 demo 文件（不含 DSH API），让右侧边栏浏览器可以加载 `dist/index.html`，同时不削弱 API 围栏。
- iframe 使用 `allow-scripts allow-forms allow-modals allow-popups` 且**不包含** `allow-same-origin` 的 sandbox：demo 脚本无法读取父页面 DOM、cookie 或 localStorage。它在回复结束后加载 `dist/index.html`；流式回复中的 island 保持为空。
- Demo 页面可以选择向父页面发送 `{ type: 'dsh-demo:resize', height }` 和 `{ type: 'dsh-demo:ready' }`，并接收 `{ type: 'dsh-demo:theme', theme }`。如果不发送这些消息，iframe 保持默认 480px 高度并使用自己的样式。
- Demo 卡片工具栏通过 DSH 内置的 `sidebarRight.openTab('browser', ...)` 在该 loopback demo 源上打开 `dist/index.html`，而不是使用系统默认程序。如果 Browser 标签类型被禁用，卡片会显示内联错误。
- `:::mermaid` 容器通过懒加载的 Mermaid 模块渲染图表。
- `:::markmap` 容器通过懒加载的 Markmap 模块渲染思维导图。
- 行内/块级 TeX 用 KaTeX 渲染，字体由 Host 提供。
- 本地文件链接通过 Chat 文件打开器打开并支持行号；本地图片目标通过鉴权文件路由解析。

Demo 站点运行在 iframe sandbox 中，不在聊天文档里。网络请求和 CPU 使用仍需正常的信任边界；不要把密钥放进 demo 文件夹。

## 数学公式

行内 `$...$` 和块级 `$$...$$` 用 KaTeX 渲染；带 `math` 标记的围栏是普通代码：

```md
行内 $E=mc^2$，块级公式：

$$
\int_0^1 x^2 \, dx
$$
```

- KaTeX 打包进渲染器并同步渲染，因此流式块保持稳定身份。
- `math` 围栏仍是普通代码块；只有 `$...$` 和 `$$...$$` 会渲染为公式。
- 样式表是文档样式之一；woff2/woff/ttf 字体由 Host 从 `lib/assets/katex/fonts` 提供。
- 公式使用 `trust: false` 和 `strict: 'ignore'`；非法公式会渲染 KaTeX 的错误文字，而不是抛异常。
- KaTeX 的无障碍 MathML 输出保留在 HTML 中，供读屏器使用。

## Mermaid 图表

`:::mermaid` 容器渲染可交互图表：

````md
:::mermaid
graph TD
  A[Markdown] --> B[Chat]
:::
````

- 只有容器形式会渲染图表；带 `mermaid` 标记的围栏是普通代码，保持正常的代码块含义。
- Mermaid 不在主渲染 bundle 中。Host 提供 `lib/mermaid.js`，页面在第一次遇到图表时导入，之后的图表复用同一模块。
- 图表跟随聊天浅色/深色主题，使用 `securityLevel: 'strict'` 渲染，支持 Ctrl/Cmd + 滚轮缩放、拖动平移、重置和全屏（Esc 关闭）。
- Mermaid 无法解析的图表会在卡片内显示错误；加载期间源码仍然可见作为回退。

## Markmap 思维导图

`:::markmap` 容器渲染可交互思维导图：

```md
:::markmap
# 项目
## 编译
- Markdown
- JSX 区域
## 渲染
- React 组件
- SSR
:::
```

- 只有容器形式会渲染思维导图；带 `markmap` 标记的围栏是普通代码。
- Markmap 不在主渲染 bundle 中。Host 提供 `lib/markmap.js`，页面在第一次遇到时导入，之后的导图复用同一模块。
- 拖动平移、Ctrl/Cmd + 滚轮缩放、点击节点折叠；工具栏提供缩放、适应、展开全部和按层级折叠的 **Level** 菜单。普通滚轮用于滚动聊天记录而不是缩放；每个 Ctrl/Cmd + 滚轮刻度约缩放 10%。
- 卡片顶部可以切换节点形状：经典（下划线标签）、卡片（圆角卡片）和极简（纯文字配细灰连线）。
- 全屏模式把导图适配到视口；Esc 或关闭按钮退出。
- 导图跟随聊天浅色/深色主题和所选节点形状；标题和列表项成为节点，段落和代码块成为备注。
- 容器语法和渲染移植自 `@mdit-react/markmap`。

## 源码结构

代码拆分到各自的 workspace 包中。只有 `packages/chat-markdown-it` 是可安装的 DSH bundle；其他包是私有库，会打包进它的 `lib/` 产物。

| 包 | 职责 |
|---|---|
| `packages/mdit-contracts` | 共享的 island 种类、页面运行时全局变量和翻译器类型 |
| `packages/mdit-render` | markdown-it 管道、GFM/KaTeX/Shiki、增量流式渲染和渲染 env |
| `packages/chat-host` | Node 侧静态 demo 路由、脚本提供和 demo 工具 |
| `packages/chat-client` | 浏览器入口、React 视图、sandbox iframe demo 外壳、内联 TSX 转译器、Markmap/Mermaid 运行时和样式 |
| `packages/chat-markdown-it` | DSH bundle 清单、patch、locales、docs、skill 以及薄 Host/skill 适配层 |

在 `chat-client` 中，`src/index.ts` 是 Cordis 浏览器入口，`src/contracts.ts` 保存 DSH 浏览器契约，`src/view/` 保存助手行、demo iframe 外壳和样式，`src/view/styles/` 包含 VitePress 样式表。渲染器测试位于 `mdit-render/test/`；内联 TSX 转译器测试位于 `chat-client/test/`；静态 demo 路由测试位于 `chat-host/test/`。

## 样式

`view/styles/` 中的主题样式表来自 VitePress 默认主题（MIT 许可），作用域限定在行根元素而不是整页：

| 样式表 | 适配 |
|---|---|
| `base.css` | preflight 包在 `.dsh-mdit` 中，只影响文档 |
| `vars.css` | `:root` 改为 `.dsh-mdit`；`.dark` 改为 `body[data-ds-dark-theme] .dsh-mdit` |
| `fonts.css` | 只保留字体族：bundle 不包含 Google Fonts 导入或 `@font-face` 文件 |
| `icons.css` | 变量声明跟随文档根元素 |
| `utils.css`、`components/vp-code-group.css` | 包在 `.dsh-mdit` 中 |
| `components/vp-code.css` | Shiki span 颜色跟随应用的深色属性 |
| `components/vp-doc.css` | `.vp-doc` 改名为 `.dsh-mdit` |

`view/styles.css` 是助手行自己的样式表，最后加载：清零 VitePress 页面壳期望的站点布局偏移（`--vp-layout-top-height`、`--vp-extra-scroll-margin`），添加思考、图片、停止状态的 chrome 和流式块包装器，跟随应用切换 Shiki 调色板，并保留紧凑版本。其他部分——链接颜色、代码背景、行内代码 chip、表格条纹、自定义块——沿用 `vars.css` 中的 VitePress 调色板。`packages/chat-client/src/index.ts` 按顺序为每张样式表安装一个 `<style data-plugin-css>` 元素，并在插件卸载时全部移除。

## 安装

### 从 npm 安装

在 DeepSeek Harness 的 **Plugins** 中安装精确的受支持版本：

```text
dsh-chat-markdown-it@0.12.1
```

请固定版本，不要只输入裸包名。在 pnpm 的 release-age 策略下，裸包名 `dsh-chat-markdown-it` 可能暂时解析到较旧的版本：`0.12.0` 只支持 DSH `0.3.x`，会被 DSH `0.4.x` 拒绝；`0.11.0` 仍声明 `esbuild` runtime 依赖，会停在构建脚本审批。`0.12.1` 面向 DSH `^0.4.0-rc.2`，没有 runtime 依赖，Client、Mermaid、Markmap 和浏览器转译器产物已经打包在 `lib/` 中。

每次发布都保持 `dependencies` 为空。仅构建期需要的包应放在 `devDependencies`（或 workspace 构建依赖）中，并打包进 `lib/`；未来的插件索引和安装说明应固定精确的受支持版本，直到旧版本离开 pnpm 的 release-age 窗口。

### 本地开发

构建 bundle，然后安装它的目录：

```sh
pnpm install
pnpm run build
```

仅用于本地开发时，可在 **Plugins** 中添加本地目录 `packages/chat-markdown-it`，或把它作为 Plugin Manager 的绝对目录 target。请在同一个 profile 里测试 registry 安装前移除本地链接；pnpm 可能遗留其 `node_modules` junction，并在重新安装时报告误导性的 EPERM。插件行是 `chat-markdown-it`。

移除 bundle 即可恢复内置渲染器。

## 随包附带的 skill

只要 profile 有 skill 注册表，Host 侧就会从 [`skills/chat-markdown/SKILL.md`](skills/chat-markdown/SKILL.md) 注册 `chat-markdown` skill。安装 bundle 就足够：每个会话的 skill 目录都会获得这份能力说明，不需要本地 skill 目录。

这份说明让模型把 Markmap、Mermaid、KaTeX、提示块、`:::react` 和 `:::demo` 直接内联输出，而不是为纯聊天请求建项目、安装 Markmap 包或截图。禁用 bundle 会连同渲染器一起移除 skill。

## 契约来源

`packages/chat-client/src/contracts.ts` 镜像本 bundle 读取的 DeepSeek Harness 浏览器契约（`conversation.chat.node` 及其 `assistant-step` payload），版本为 dsh `0.4.0-rc.2`。包声明了 `engines.dsh: ^0.4.0-rc.2`；扩宽这个范围前，请重新阅读 `@deepseek-ai/dsh-client-ui-chat` 和 `@deepseek-ai/dsh-client-ui-slots`。
