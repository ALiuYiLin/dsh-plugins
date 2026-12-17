/**
 * Node-side surface for the chat renderer. Hosts compile inline `::: react`
 * modules, bundle `::: demo` files, and serve the resulting modules over HTTP.
 */
export { compileModule, ISLAND_RUNTIME_GLOBAL } from './compile.ts'
export {
  buildDemo,
  createDemoId,
  createRequestDir,
  DEMO_DIRECTORY,
  isDemoId,
  requestId,
  resolveDemoEntry,
} from './demo.ts'
export type { DemoBuild, DemoDiagnostic, DemoLookup } from './demo.ts'
export { createDemoCheckTool } from './demo-tool.ts'
export type { DemoCheckTool, DemoCheckValue, ToolsService } from './demo-tool.ts'
export { registerIslandRoutes } from './server.ts'
export type { HostRouteOptions, HostWebServer } from './server.ts'
