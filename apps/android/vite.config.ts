import { defineConfig } from 'vite';
export default defineConfig({ base: './', build: { target: 'es2023', outDir: 'dist', emptyOutDir: true }, server: { host: '127.0.0.1', port: 5177, strictPort: true } });
