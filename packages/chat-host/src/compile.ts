/**
 * Compile one author module into a browser ES module.
 *
 * The source is a module body that ends with `export default <Component>`, as
 * written inside a `::: react` container or a `jsx` fence. The generated module
 * reads React from the page runtime the Client half installs, so author code
 * needs no imports.
 */
import { transform } from 'sucrase'

/** Global the Client half installs before any compiled module loads. */
export const ISLAND_RUNTIME_GLOBAL = '__dshMarkdownIslandRuntime'

/** React names the generated module may use without importing them. */
const REACT_NAMES = [
  'useState', 'useEffect', 'useLayoutEffect', 'useMemo', 'useRef', 'useCallback',
  'useReducer', 'useContext', 'useId', 'useSyncExternalStore', 'useTransition',
  'Fragment', 'createElement', 'createContext', 'forwardRef', 'memo', 'lazy',
]

/** A module body must end with a default export for the page to mount it. */
const DEFAULT_EXPORT = /(?:^|\n)\s*export\s+default\s+/u

/**
 * Compile an author module into an ES module with a default component export.
 *
 * @param body - module source, ending with `export default <Component>`.
 * @returns an ES module whose default export is the component.
 * @throws when the source has no default export or is not valid TSX.
 */
export function compileModule(body: string): string {
  if (!DEFAULT_EXPORT.test(body)) {
    throw new Error('react container needs an export default component')
  }
  const source = [
    `const __runtime = window.${ISLAND_RUNTIME_GLOBAL}`,
    'if (__runtime === undefined) { throw new Error("chat-markdown-it: the island runtime is not installed") }',
    'const React = __runtime.React',
    `const { ${REACT_NAMES.join(', ')} } = React`,
    '',
    body,
    '',
  ].join('\n')
  return transform(source, {
    transforms: ['jsx', 'typescript'],
    jsxRuntime: 'classic',
    production: true,
    filePath: 'dsh-markdown-island.tsx',
  }).code
}
