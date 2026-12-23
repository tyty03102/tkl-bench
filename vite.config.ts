import { defineConfig } from 'vite';
// relative base: the built site works from any folder or subpath
export default defineConfig({ base: './', worker: { format: 'es' }, build: { target: 'es2022', chunkSizeWarningLimit: 900, rollupOptions: { input: { index: 'index.html', credits: 'credits.html' } } } });
