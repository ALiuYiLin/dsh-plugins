/**
 * Build the two artifacts the bundle ships:
 *
 * - `lib/index.js` — the Host half, plain ESM.
 * - `lib/client.js` — the browser half, a CommonJS bundle wrapped in the
 *   `window.__ModuleLoader__.load({ id, factory })` registration the DeepSeek
 *   Harness browser kernel expects. React stays external because the kernel
 *   supplies it through the shared module table.
 */
import { build } from 'esbuild'
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const packageDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const outDir = path.join(packageDir, 'lib')
const packageJson = JSON.parse(await readFile(path.join(packageDir, 'package.json'), 'utf8'))

const shared = {
  bundle: true,
  target: 'es2022',
  logLevel: 'info',
  define: { 'process.env.NODE_ENV': '"production"' },
}

await mkdir(outDir, { recursive: true })

const host = await build({
  ...shared,
  entryPoints: [path.join(packageDir, 'src/index.ts')],
  format: 'esm',
  platform: 'node',
  // esbuild powers the runtime demo bundler; it resolves its platform binary
  // from the installed package, so it must not be inlined into the Host bundle.
  external: ['esbuild', 'electron'],
  write: false,
})

const client = await build({
  ...shared,
  entryPoints: [path.join(packageDir, 'src/client/index.ts')],
  format: 'cjs',
  platform: 'browser',
  jsx: 'automatic',
  external: ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client'],
  loader: { '.css': 'text' },
  write: false,
})

// Mermaid is served by the Host on the first diagram instead of riding in the
// renderer bundle. It is a standalone ES module the page dynamic-imports.
const mermaid = await build({
  ...shared,
  entryPoints: [path.join(packageDir, 'src/client/mermaid-entry.ts')],
  format: 'esm',
  platform: 'browser',
  minify: true,
  write: false,
})

// Markmap follows the same lazy pattern: one standalone ES module with the
// parser, d3 view, and toolbar, served on the first mindmap.
const markmap = await build({
  ...shared,
  entryPoints: [path.join(packageDir, 'src/client/markmap-entry.ts')],
  format: 'esm',
  platform: 'browser',
  minify: true,
  write: false,
})

const hostCode = host.outputFiles[0]?.text
const clientCode = client.outputFiles[0]?.text
const mermaidCode = mermaid.outputFiles[0]?.text
const markmapCode = markmap.outputFiles[0]?.text
if (hostCode === undefined || clientCode === undefined || mermaidCode === undefined || markmapCode === undefined) {
  throw new Error('esbuild produced no output files')
}

// The module id must equal the package name: the browser kernel resolves the
// package manifest and looks the bundle up by that id.
const clientBundle = [
  'window.__ModuleLoader__.load({',
  `id: ${JSON.stringify(packageJson.name)},`,
  'factory: (require) => {',
  'var module = { exports: {} };',
  'var exports = module.exports;',
  clientCode,
  'return module.exports;',
  '},',
  '});',
  '',
].join('\n')

await writeFile(path.join(outDir, 'index.js'), hostCode)
await writeFile(path.join(outDir, 'client.js'), clientBundle)
await writeFile(path.join(outDir, 'mermaid.js'), mermaidCode)
await writeFile(path.join(outDir, 'markmap.js'), markmapCode)

// KaTeX's stylesheet loads its woff2/woff/ttf faces from the Host font route.
const fontsTarget = path.join(outDir, 'assets', 'katex', 'fonts')
await rm(fontsTarget, { recursive: true, force: true })
await cp(path.join(packageDir, 'node_modules', 'katex', 'dist', 'fonts'), fontsTarget, { recursive: true })

console.log(`built ${path.relative(packageDir, outDir)}/index.js, lib/client.js, lib/mermaid.js, lib/markmap.js, and lib/assets/katex/fonts`)




