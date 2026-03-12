import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    node: 'src/node.ts',
    types: 'src/types.ts',
  },
  format: ['esm'],
  dts: true,
  clean: true,
  outDir: 'dist',
  external: ['@google/genai'],
  splitting: false,
  sourcemap: false,
  target: 'es2022',
});
