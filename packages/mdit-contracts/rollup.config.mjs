import esbuild from 'rollup-plugin-esbuild'

export default {
  input: 'src/index.ts',
  output: { file: 'lib/index.js', format: 'es', sourcemap: false },
  plugins: [esbuild({ target: 'es2022', tsconfig: 'tsconfig.json' })],
}
