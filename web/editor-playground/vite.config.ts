import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // editor-core's TypeScript source, not its dist/: a change there shows here at once.
      '@codertapsu/editor-core': fileURLToPath(
        new URL('../../packages/next/core/src/index.ts', import.meta.url),
      ),
    },
    // One copy of each, as in the app: two ProseMirror instances break the editor.
    dedupe: ['react', 'react-dom', '@tiptap/core', '@tiptap/pm'],
  },
  // `host: true` serves on the LAN, so a phone on the same Wi-Fi can open it.
  server: { host: true, port: 5180, strictPort: true },
  preview: { host: true, port: 5180, strictPort: true },
});
