import { availableParallelism } from 'node:os'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Keep file isolation while limiting simultaneous copies of the campus fixtures.
    maxWorkers: Math.max(1, Math.min(4, availableParallelism() - 1)),
  },
})
