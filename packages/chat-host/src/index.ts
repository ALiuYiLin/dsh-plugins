/**
 * Node-side static services for the chat Markdown plugin: demo site lookup,
 * static-file routes, the demo_check tool, and Mermaid/Markmap/compiler scripts.
 */
export {
  createDemoId,
  createRequestDir,
  DEMO_DIRECTORY,
  DEMO_ENTRY,
  isDemoId,
  resolveDemoAsset,
  resolveDemoEntry,
  workspaceName,
} from './demo.ts'
export type { DemoLookup } from './demo.ts'
export { createDemoCheckTool } from './demo-tool.ts'
export type { DemoCheckError, DemoCheckTool, DemoCheckValue, ToolsService } from './demo-tool.ts'
export { DEMO_BROWSER_ORIGIN_PATH, registerIslandRoutes } from './server.ts'
export type { HostRouteOptions, HostWebServer } from './server.ts'
