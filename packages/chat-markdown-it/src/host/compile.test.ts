import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { compileComponent } from './compile.ts'

/** Make the compiled module's runtime global resolvable in this process. */
function installRuntime(): void {
  ;(globalThis as Record<string, unknown>).window = { __dshMarkdownIslandRuntime: { React } }
}

/** Load one compiled module through a data URL, as the page loads it by URL. */
async function load(code: string): Promise<{ default: React.ComponentType }> {
  const url = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
  return await import(url) as { default: React.ComponentType }
}

test('compiles hook state and JSX into a component', async () => {
  installRuntime()
  const code = compileComponent([
    'const [count] = useState(0)',
    'return <div className="demo">count is : <>{count}</></div>',
  ].join('\n'))
  const module = await load(code)
  assert.equal(
    renderToStaticMarkup(React.createElement(module.default)),
    '<div class="demo">count is : 0</div>',
  )
})

test('compiles a component that uses effect and memo hooks', async () => {
  installRuntime()
  const code = compileComponent([
    'const [label] = useState("ready")',
    'useEffect(() => {}, [label])',
    'const text = useMemo(() => label.toUpperCase(), [label])',
    'return <span>{text}</span>',
  ].join('\n'))
  const module = await load(code)
  assert.equal(renderToStaticMarkup(React.createElement(module.default)), '<span>READY</span>')
})

test('rejects invalid component source', () => {
  assert.throws(() => compileComponent('return <div>'))
})
