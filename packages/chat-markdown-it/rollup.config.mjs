import { builtinModules } from 'node:module'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import commonjs from '@rollup/plugin-commonjs'
import json from '@rollup/plugin-json'
import nodeResolve from '@rollup/plugin-node-resolve'
import terser from '@rollup/plugin-terser'
import esbuild from 'rollup-plugin-esbuild'

const packageDir = path.dirname(fileURLToPath(import.meta.url))
const packageJson = JSON.parse(readFileSync(path.join(packageDir, 'package.json'), 'utf8'))

const nodeExternal = id =>
  id === 'esbuild'
  || id === 'electron'
  || id.startsWith('node:')
  || builtinModules.includes(id)
const reactExternal = /^react($|\/)|^react-dom($|\/)/

/** Wrap the CJS client module in the DSH browser kernel's loader envelope. */
function wrapClient() {
  return {
    name: 'dsh-client-module-loader',
    generateBundle(_options, bundle) {
      for (const item of Object.values(bundle)) {
        if (item.type !== 'chunk') continue
        item.code = [
          'window.__ModuleLoader__.load({',
          `id: ${JSON.stringify(packageJson.name)},`,
          'factory: (require) => {',
          'var module = { exports: {} };',
          'var exports = module.exports;',
          item.code,
          'return module.exports;',
          '},',
          '});',
          '',
        ].join('\n')
      }
    },
  }
}

export default [
  {
    input: path.join(packageDir, 'src/index.ts'),
    external: nodeExternal,
    plugins: [
      nodeResolve({ preferBuiltins: true }),
      commonjs({ transformMixedEsModules: true }),
      esbuild({ target: 'es2022', tsconfig: 'tsconfig.json' }),
    ],
    output: { file: path.join(packageDir, 'lib/index.js'), format: 'es', sourcemap: false },
  },
  {
    input: path.join(packageDir, '../chat-client/lib/index.js'),
    external: reactExternal,
    plugins: [
      nodeResolve({ browser: true, preferBuiltins: false }),
      commonjs({ transformMixedEsModules: true }),
      wrapClient(),
    ],
    output: { file: path.join(packageDir, 'lib/client.js'), format: 'cjs', exports: 'named', sourcemap: false },
  },
  {
    input: path.join(packageDir, '../chat-client/lib/mermaid-entry.js'),
    plugins: [
      nodeResolve({ browser: true, exportConditions: ['browser', 'import', 'default'], preferBuiltins: false }),
      json(),
      commonjs({ transformMixedEsModules: true }),
      terser(),
    ],
    output: { file: path.join(packageDir, 'lib/mermaid.js'), format: 'es', inlineDynamicImports: true, sourcemap: false },
  },
  {
    input: path.join(packageDir, '../chat-client/lib/markmap-entry.js'),
    plugins: [
      nodeResolve({ browser: true, exportConditions: ['browser', 'import', 'default'], preferBuiltins: false }),
      json(),
      commonjs({ transformMixedEsModules: true }),
      terser(),
    ],
    output: { file: path.join(packageDir, 'lib/markmap.js'), format: 'es', inlineDynamicImports: true, sourcemap: false },
  },
  {
    input: path.join(packageDir, '../chat-client/lib/react-compiler-entry.js'),
    plugins: [
      nodeResolve({ browser: true, exportConditions: ['browser', 'import', 'default'], preferBuiltins: false }),
      commonjs({ transformMixedEsModules: true }),
      terser(),
    ],
    output: { file: path.join(packageDir, 'lib/react-compiler.js'), format: 'es', sourcemap: false },
  },
]
