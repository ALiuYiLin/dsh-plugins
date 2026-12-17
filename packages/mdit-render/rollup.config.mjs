import esbuild from 'rollup-plugin-esbuild'

const external = [
  '@dsh-plugins/mdit-contracts',
  /^markdown-it($|\/)/,
  /^markdown-it-cjk-friendly($|\/)/,
  /^@mdit\//,
  /^@shikijs\//,
  /^shiki($|\/)/,
  /^katex($|\/)/,
]

export default {
  input: 'src/index.ts',
  external,
  output: { file: 'lib/index.js', format: 'es', sourcemap: false },
  plugins: [esbuild({ target: 'es2022', tsconfig: 'tsconfig.json' })],
}
