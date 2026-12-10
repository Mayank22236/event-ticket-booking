import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    include: [
      process.env.INTEGRATION === '1'
        ? 'tests/**/*.integration.test.ts'
        : 'tests/**/*.unit.test.ts',
    ],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 120000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/index.ts', 'src/admin.ts'],
      reporter: ['text', 'html', 'json-summary'],
      reportsDirectory: '../reports/coverage',
    },
  },
});
