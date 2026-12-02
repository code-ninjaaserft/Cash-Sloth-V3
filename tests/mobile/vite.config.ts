import { defineConfig } from 'vite';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const fromAndroid = createRequire(
  new URL('../../apps/android/package.json', import.meta.url),
);
export default defineConfig({
  publicDir: fileURLToPath(
    new URL('../../apps/android/public', import.meta.url),
  ),
  resolve: {
    alias: {
      '@cash-sloth/application': fileURLToPath(
        new URL('../../packages/application/src/index.ts', import.meta.url),
      ),
      '@cash-sloth/contracts': fileURLToPath(
        new URL('../../packages/contracts/src/index.ts', import.meta.url),
      ),
      '@cash-sloth/domain': fileURLToPath(
        new URL('../../packages/domain/src/index.ts', import.meta.url),
      ),
      'react-dom/client': fromAndroid.resolve('react-dom/client'),
      'react/jsx-dev-runtime': fromAndroid.resolve('react/jsx-dev-runtime'),
      'react/jsx-runtime': fromAndroid.resolve('react/jsx-runtime'),
      react: fromAndroid.resolve('react'),
    },
  },
});
