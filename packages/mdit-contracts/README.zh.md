# @dsh-plugins/mdit-contracts

[English](README.md)

`dsh-chat-markdown-it` 工作区共享的类型和常量包。它没有运行时依赖，可以同时被 Node 和浏览器引用。

## 导出内容

- Island 类型：`REACT_ISLAND_KIND`、`DEMO_ISLAND_KIND`、`MERMAID_ISLAND_KIND`、`MARKMAP_ISLAND_KIND`
- `IslandKind`
- `Translate`：渲染器使用的翻译函数类型
- 编译协议：`CompileRequest`、`CompileResponse`
- Demo 协议：`DemoRequest`、`DemoResponse`

这些协议是 `mdit-render`、`chat-host` 和 `chat-client` 之间的边界。同一大版本协议内应保持向后兼容。

## 开发

```sh
pnpm --filter @dsh-plugins/mdit-contracts typecheck
pnpm --filter @dsh-plugins/mdit-contracts build
```

Rollup 构建输出 `lib/index.js`，`tsc -p tsconfig.build.json` 输出 `lib/index.d.ts`。
