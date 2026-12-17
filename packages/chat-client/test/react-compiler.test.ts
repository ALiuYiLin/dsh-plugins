import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as React from 'react'
import * as jsxRuntime from 'react/jsx-runtime'
import { renderToStaticMarkup } from 'react-dom/server'
import { compileReactModule } from '../src/react-compiler.ts'

/** Install the same runtime the Client half exposes to compiled modules. */
function installRuntime(): void {
  ;(globalThis as Record<string, unknown>).window = {
    __dshMarkdownIslandRuntime: { React, jsxRuntime },
  }
}

/** Load one compiled module through a data URL, as the page loads it by URL. */
async function load(code: string): Promise<{ default: React.ComponentType }> {
  const url = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
  return await import(url) as { default: React.ComponentType }
}

test('compiles explicit React imports, hooks, automatic JSX and the default export', async () => {
  installRuntime()
  const code = await compileReactModule([
    'import React, { useState } from "react"',
    'function Counter() {',
    '  const [count] = useState(0)',
    '  const label = React.useMemo(() => `count is : ${count}`, [count])',
    '  return <div className="demo">{label}</div>',
    '}',
    'export default Counter',
  ].join('\n'))
  const module = await load(code)
  assert.equal(
    renderToStaticMarkup(React.createElement(module.default)),
    '<div class="demo">count is : 0</div>',
  )
})

test('allows React APIs outside the old injected list', async () => {
  installRuntime()
  const code = await compileReactModule([
    'import { useDeferredValue, useMemo } from "react"',
    'function Label() {',
    '  const value = useDeferredValue("ready")',
    '  const text = useMemo(() => value.toUpperCase(), [value])',
    '  return <span>{text}</span>',
    '}',
    'export default Label',
  ].join('\n'))
  const module = await load(code)
  assert.equal(renderToStaticMarkup(React.createElement(module.default)), '<span>READY</span>')
})

test('allows namespace imports from react', async () => {
  installRuntime()
  const code = await compileReactModule([
    'import * as React from "react"',
    'function Label() {',
    '  const [value] = React.useState("ok")',
    '  return <span>{value}</span>',
    '}',
    'export default Label',
  ].join('\n'))
  const module = await load(code)
  assert.equal(renderToStaticMarkup(React.createElement(module.default)), '<span>ok</span>')
})

test('rejects a module without a default export', async () => {
  await assert.rejects(
    () => compileReactModule('import React from "react"\nfunction Counter() { return <b>x</b> }'),
    /export default/u,
  )
})

test('rejects invalid component source', async () => {
  await assert.rejects(
    () => compileReactModule('export default function Broken() { return <div> }'),
  )
})

test('rejects react-dom imports', async () => {
  await assert.rejects(
    () => compileReactModule('import { createPortal } from "react-dom"\nexport default function A() { return null }'),
    /react-dom.*:::demo/u,
  )
})

test('rejects npm package imports', async () => {
  await assert.rejects(
    () => compileReactModule('import * as echarts from "echarts"\nexport default function A() { return null }'),
    /echarts.*:::demo/u,
  )
})

test('rejects dynamic imports', async () => {
  await assert.rejects(
    () => compileReactModule('const load = () => import("echarts")\nexport default function A() { return null }'),
    /dynamic imports/u,
  )
})
