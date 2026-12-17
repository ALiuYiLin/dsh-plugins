import { builtinModules } from 'node:module'
import esbuild from 'rollup-plugin-esbuild'

const external = new Set([
  'esbuild',
  'sucrase',
  '@dsh-plugins/mdit-contracts',
  ...builtinModules,
  ...builtinModules.map(name => `node:${name}`),
])

export default {
  input: 'src/index.ts',
  external: id => external.has(id),
  output: { file: 'lib/index.js', format: 'es', sourcemap: false },
  plugins: [esbuild({ target: 'es2022', tsconfig: 'tsconfig.json' })],
}
