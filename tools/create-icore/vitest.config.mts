import { defineConfig } from 'vitest/config';

export default defineConfig(() => ({
  resolve: {
    tsconfigPaths: true,
  },
  root: import.meta.dirname,
  cacheDir: '../../node_modules/.vite/tools/create-icore',
  test: {
    name: 'create-icore',
    watch: false,
    globals: true,
    environment: 'node',
    // One temp root per run, removed afterwards: the scaffold tests create ~60 directories each.
    globalSetup: ['./vitest.global-setup.mjs'],
    include: ['{src,tests}/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
    passWithNoTests: true,
    reporters: ['default'],
    coverage: {
      reportsDirectory: '../../coverage/tools/create-icore',
      provider: 'v8' as const,
    },
  },
}));
