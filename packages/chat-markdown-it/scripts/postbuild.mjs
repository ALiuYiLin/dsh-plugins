/** Copy runtime assets after Rollup has written the JavaScript bundles. */
import { cp, rm } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const packageDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const fontsTarget = path.join(packageDir, 'lib', 'assets', 'katex', 'fonts')
await rm(fontsTarget, { recursive: true, force: true })
await cp(path.join(packageDir, 'node_modules', 'katex', 'dist', 'fonts'), fontsTarget, { recursive: true })
console.log('copied KaTeX fonts to lib/assets/katex/fonts')
