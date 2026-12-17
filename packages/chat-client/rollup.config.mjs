import nodeResolve from '@rollup/plugin-node-resolve'
import commonjs from '@rollup/plugin-commonjs'
import esbuild from 'rollup-plugin-esbuild'

const external = [
  '@dsh-plugins/mdit-render',
  '@dsh-plugins/mdit-contracts',
  /^react($|\/)/,
  /^react-dom($|\/)/,
  /^@markmap\//,
  /^mermaid($|\/)/,
]

const cssText = {
  name: 'css-text',
  transform(code, id) {
    if (!id.endsWith('.css')) return null
    return { code: `export default ${JSON.stringify(code)}`, map: null }
  },
}

export default {
  input: {
    index: 'src/index.ts',
    'markmap-entry': 'src/markmap-entry.ts',
    'mermaid-entry': 'src/mermaid-entry.ts',
    'react-compiler-entry': 'src/react-compiler-entry.ts',
    preview: 'src/preview.tsx',
  },
  external,
  output: {
    dir: 'lib',
    format: 'es',
    entryFileNames: '[name].js',
    chunkFileNames: 'chunks/[name]-[hash].js',
    sourcemap: false,
  },
  plugins: [
    nodeResolve({ extensions: ['.ts', '.tsx', '.js', '.jsx', '.css'] }),
    commonjs({ transformMixedEsModules: true }),
    cssText,
    esbuild({ target: 'es2022', tsconfig: 'tsconfig.json' }),
  ],
}
