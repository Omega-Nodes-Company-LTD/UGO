import { defineConfig } from "vitest/config";

/** Il test di regressione del carattere (UGOMKT-9): COSTA DENARO su OpenRouter, quindi fuori da `test:integration`. */
export default defineConfig({
  test: {
    include: ["tests/character/**/*.character.test.ts"],
    testTimeout: 1_500_000,
    hookTimeout: 300_000,
    fileParallelism: false,
  },
});
