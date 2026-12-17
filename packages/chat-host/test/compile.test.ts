import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { compileModule } from '../src/compile.ts'

/** Make the compiled module's runtime global resolvable in this process. */
function installRuntime(): void {
  ;(globalThis as Record<string, unknown>).window = { __dshMarkdownIslandRuntime: { React } }
}

/** Load one compiled module through a data URL, as the page loads it by URL. */
async function load(code: string): Promise<{ default: React.ComponentType }> {
  const url = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
  return await import(url) as { default: React.ComponentType }
}

test('compiles hook state, JSX, and the default export', async () => {
  installRuntime()
  const code = compileModule([
    'function Counter() {',
    '  const [count] = useState(0)',
    '  return <div className="demo">count is : <>{count}</></div>',
    '}',
    'export default Counter',
  ].join('\n'))
  const module = await load(code)
  assert.equal(
    renderToStaticMarkup(React.createElement(module.default)),
    '<div class="demo">count is : 0</div>',
  )
})

test('compiles a component that uses effect and memo hooks', async () => {
  installRuntime()
  const code = compileModule([
    'function Label() {',
    '  const [label] = useState("ready")',
    '  useEffect(() => {}, [label])',
    '  const text = useMemo(() => label.toUpperCase(), [label])',
    '  return <span>{text}</span>',
    '}',
    'export default Label',
  ].join('\n'))
  const module = await load(code)
  assert.equal(renderToStaticMarkup(React.createElement(module.default)), '<span>READY</span>')
})

test('rejects a module without a default export', () => {
  assert.throws(() => compileModule('function Counter() { return <b>x</b> }'), /export default/u)
})

test('rejects invalid component source', () => {
  assert.throws(() => compileModule('export default function Broken() { return <div> }'))
})
