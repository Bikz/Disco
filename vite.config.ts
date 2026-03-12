import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      {
        find: '@disco/core/node',
        replacement: path.resolve(__dirname, 'packages/core/src/node.ts'),
      },
      {
        find: '@disco/core/types',
        replacement: path.resolve(__dirname, 'packages/core/src/types.ts'),
      },
      {
        find: '@disco/core',
        replacement: path.resolve(__dirname, 'packages/core/src/index.ts'),
      },
    ],
  },
  server: {
    port: 4176,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react')) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/convex')) {
            return 'convex-vendor';
          }
          if (id.includes('src/components/cloud')) {
            return 'cloud-surfaces';
          }
          return undefined;
        },
      },
    },
  },
});
