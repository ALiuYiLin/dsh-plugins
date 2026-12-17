/**
 * Compile one author module into a browser ES module.
 *
 * `::: react` is a standard ESM/TSX module: the author imports React and hooks
 * explicitly. The Host transforms it to CJS with automatic JSX and wraps it in
 * an ESM facade. The facade's `require` resolves only `react` and
 * `react/jsx-runtime` to the page runtime, so the component shares the page's
 * single React instance without injected hook names.
 */
import { build } from 'esbuild'

/** Global the Client half installs before any compiled module loads. */
export const ISLAND_RUNTIME_GLOBAL = '__dshMarkdownIslandRuntime'

/** The only modules an inline `::: react` module may import. */
const ALLOWED_IMPORTS = new Set(['react', 'react/jsx-runtime'])

/** A module body must end with a default export for the page to mount it. */
const DEFAULT_EXPORT = /(?:^|\n)\s*export\s+default\s+/u

/**
 * Validate imports from the esbuild metafile. Using the metafile catches
 * unused imports too; esbuild would otherwise tree-shake them out of the output.
 * @param metafile - build analysis from the stdin module.
 */
function validateImports(metafile: {
  readonly inputs: Readonly<Record<string, {
    readonly imports: readonly { readonly path: string; readonly kind: string }[]
  }>>
}): void {
  for (const input of Object.values(metafile.inputs)) {
    for (const item of input.imports) {
      if (item.kind !== 'import-statement') {
        throw new Error(':::react only supports static imports; use :::demo for dynamic imports and require()')
      }
      if (!ALLOWED_IMPORTS.has(item.path)) {
        throw new Error(
          `:::react only supports imports from "react" and "react/jsx-runtime"; cannot import "${item.path}". Use :::demo for npm packages or relative files.`,
        )
      }
    }
  }
}

/**
 * Compile an author module into an ES module with a default component export.
 * @param body - standard ESM/TSX source, ending with `export default`.
 * @returns an ES module whose default export is the component.
 * @throws when imports are outside the inline React subset, the default
 * export is missing, or the source is not valid TSX.
 */
export async function compileModule(body: string): Promise<string> {
  if (!DEFAULT_EXPORT.test(body)) {
    throw new Error('react container needs an export default component')
  }

  // `external: ['*']` turns this into syntax/import analysis plus a CJS
  // transform: nothing is resolved or bundled here. The inline contract only
  // accepts the two React runtime modules; everything else belongs in :::demo.
  const result = await build({
    stdin: {
      contents: body,
      loader: 'tsx',
      sourcefile: 'dsh-markdown-island.tsx',
    },
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'browser',
    jsx: 'automatic',
    jsxImportSource: 'react',
    target: 'es2022',
    external: ['*'],
    metafile: true,
    logLevel: 'silent',
  })
  if (result.metafile === undefined) throw new Error('react compile produced no metafile')
  validateImports(result.metafile)
  const transformed = result.outputFiles[0]
  if (transformed === undefined) throw new Error('react compile produced no output')

  // The generated CJS uses require("react") / require("react/jsx-runtime").
  // Other requires could only come from author-written require() calls, which
  // are outside the inline contract.
  for (const match of transformed.text.matchAll(/require\((["'])([^"']+)\1\)/gu)) {
    const specifier = match[2]
    if (specifier === undefined || !ALLOWED_IMPORTS.has(specifier)) {
      throw new Error(
        `:::react only supports imports from "react" and "react/jsx-runtime"; cannot require ${specifier === undefined ? 'that module' : `"${specifier}"`}. Use :::demo for npm packages or relative files.`,
      )
    }
  }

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
    transformed.text,
    '})(__require, __module, __exports)',
    'if (__module.exports.default === undefined) { throw new Error(":::react module has no default export") }',
    'export default __module.exports.default',
    '',
  ].join('\n')
}
