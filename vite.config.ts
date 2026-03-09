import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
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
