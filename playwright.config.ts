import { defineConfig } from "@playwright/test";

const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 3100);
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:${PORT}`;
const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/shien_friends_test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  reporter: "list",
  use: {
    baseURL: BASE_URL,
  },
  webServer: {
    command: `pnpm dev --port ${PORT} --hostname 127.0.0.1`,
    url: `${BASE_URL}/api/projects`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      ...process.env,
      DATABASE_URL: TEST_DATABASE_URL,
      AUTH_SECRET:
        process.env.AUTH_SECRET ??
        "playwright-test-secret-key-at-least-32-bytes-long",
      AUTH_TRUST_HOST: "true",
      NEXTAUTH_URL: BASE_URL,
    },
  },
});
