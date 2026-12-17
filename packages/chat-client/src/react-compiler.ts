/**
 * Browser-side TSX transpiler for inline `::: react` modules.
 *
 * The page runtime provides React and react/jsx-runtime. This module only
 * transforms the author's TSX to CommonJS and wraps it with a tiny require
 * bridge; no npm packages or relative files are resolved here.
 */
import { transform } from 'sucrase'
import { ISLAND_RUNTIME_GLOBAL } from '@dsh-plugins/mdit-contracts'

/** Only the page-provided React runtimes may be imported. */
const ALLOWED_IMPORTS = new Set(['react', 'react/jsx-runtime'])

/** A module body must end with a default export for the page to mount it. */
const DEFAULT_EXPORT = /(?:^|\n)\s*export\s+default\s+/u

/**
 * Transpile one author TSX module into an ESM facade for the page.
 * @param body - standard ESM/TSX source ending with `export default`.
 * @returns an ES module whose default export is the component.
 * @throws when the default export is missing, imports are unsupported, or the source is invalid TSX.
 */
export async function compileReactModule(body: string): Promise<string> {
  if (!DEFAULT_EXPORT.test(body)) {
    throw new Error('react container needs an export default component')
  }
  if (/\bimport\s*\(/u.test(body) || /\bimport\.meta\b/u.test(body)) {
    throw new Error(':::react only supports static imports; use :::demo for dynamic imports and require()')
  }
  for (const match of body.matchAll(/(?:^|[\n;])\s*(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?(["'])([^"']+)\1/gu)) {
    const specifier = match[2] ?? ''
    if (!ALLOWED_IMPORTS.has(specifier)) {
      throw new Error(
        `:::react only supports imports from "react" and "react/jsx-runtime"; cannot import "${specifier}". Use :::demo for npm packages or relative files.`,
      )
    }
  }
  const requires = [...body.matchAll(/\brequire\s*\(\s*(["'])([^"']+)\1\s*\)/gu)]
  for (const match of requires) {
    const specifier = match[2] ?? ''
    if (!ALLOWED_IMPORTS.has(specifier)) {
      throw new Error(
        `:::react only supports imports from "react" and "react/jsx-runtime"; cannot import "${specifier}". Use :::demo for npm packages or relative files.`,
      )
    }
  }
  if ([...body.matchAll(/\brequire\s*\(/gu)].length > requires.length) {
    throw new Error(':::react only supports static imports; use :::demo for dynamic imports and require()')
  }
  const transformed = transform(body, {
    transforms: ['jsx', 'typescript', 'imports'],
    jsxRuntime: 'automatic',
    production: true,
    filePath: 'dsh-markdown-island.tsx',
  }).code

  return [
    `const __runtime = window.${ISLAND_RUNTIME_GLOBAL}`,
    'if (__runtime === undefined) { throw new Error("chat-markdown-it: the island runtime is not installed") }',
    'const __require = (id) => {',
    '  if (id === "react") return __runtime.React',
    '  if (id === "react/jsx-runtime") return __runtime.jsxRuntime',
    '  throw new Error(`:::react cannot import "${id}"; use :::demo for other packages`)',
    '}',
    'const __module = { exports: {} }',
    'const __exports = __module.exports',
    ';(function (require, module, exports) {',
    transformed,
    '})(__require, __module, __exports)',
    'if (__module.exports.default === undefined) { throw new Error(":::react module has no default export") }',
    'export default __module.exports.default',
    '',
  ].join('\n')
}
