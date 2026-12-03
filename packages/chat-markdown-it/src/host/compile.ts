/**
 * Compile one author component body into a browser ES module.
 *
 * The fence body is a React function body: statements followed by a returned
 * JSX expression. The generated module reads React from the page runtime the
 * Client half installs, so it needs no bare imports and can be loaded with a
 * dynamic `import()`.
 */
import { transform } from 'sucrase'

/** Global the Client half installs before any compiled module loads. */
export const ISLAND_RUNTIME_GLOBAL = '__dshMarkdownIslandRuntime'

/** React names the generated component body may use without importing them. */
const REACT_NAMES = [
  'useState', 'useEffect', 'useLayoutEffect', 'useMemo', 'useRef', 'useCallback',
  'useReducer', 'useContext', 'useId', 'useSyncExternalStore', 'useTransition',
  'Fragment', 'createElement', 'createContext', 'forwardRef', 'memo', 'lazy',
]

/**
 * Compile a component body into an ES module exporting its default component.
 *
 * The body has the same shape as a React function component before its JSX:
 * hook calls and other statements, then a `return` of the rendered tree.
 * @param body - author source from a `jsx` fence.
 * @returns an ES module whose default export is the component.
 * @throws when the source is not valid TSX.
 */
export function compileComponent(body: string): string {
  const source = [
    `const __runtime = window.${ISLAND_RUNTIME_GLOBAL}`,
    'if (__runtime === undefined) { throw new Error("chat-markdown-it: the island runtime is not installed") }',
    'const React = __runtime.React',
    `const { ${REACT_NAMES.join(', ')} } = React`,
    '',
    'export default function DshMarkdownIsland() {',
    body,
    '}',
    '',
  ].join('\n')
  return transform(source, {
    transforms: ['jsx', 'typescript'],
    jsxRuntime: 'classic',
    production: true,
    filePath: 'dsh-markdown-island.tsx',
  }).code
}
