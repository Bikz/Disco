import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    disco: 'src/disco.ts',
    'generate-updates': 'src/generate-updates.ts',
  },
  format: ['esm'],
  dts: true,
  clean: true,
  outDir: 'dist',
  external: ['@disco/core', '@disco/core/node', '@disco/core/types'],
  splitting: false,
  sourcemap: false,
  target: 'es2022',
  banner: {
    js: '#!/usr/bin/env node',
  },
});
