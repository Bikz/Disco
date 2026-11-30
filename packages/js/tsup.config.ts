import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
  },
  format: ['esm'],
  dts: true,
  clean: true,
  outDir: 'dist',
  external: ['@disco/core', '@disco/core/types'],
  splitting: false,
  sourcemap: false,
  target: 'es2022',
});
