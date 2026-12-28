import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";

try { process.loadEnvFile(); } catch { /* CI sets the variables itself */ }
// a new password for every run; the test workers get it through the environment
process.env.E2E_PASSWORD ??= randomBytes(12).toString("base64url");
const url = "http://localhost:3100";

/** Runs against the built app, so run "npm run build" first. */
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: url, viewport: { width: 1366, height: 800 }, screenshot: "only-on-failure", actionTimeout: 8_000 },
  webServer: {
    command: "tsx tests/e2e/prepare.ts && next start -p 3100",
    url: `${url}/login`,
    timeout: 90_000,
    reuseExistingServer: false,
    env: { DATABASE_URL: process.env.TEST_DATABASE_URL ?? "", E2E_PASSWORD: process.env.E2E_PASSWORD },
  },
});
