import { defineConfig } from "@playwright/test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
export default defineConfig({
  testDir: "./tests",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:3100",
    browserName: "chromium",
    screenshot: "only-on-failure",
    // Offline environments may not download Playwright's browsers; point at a
    // system Chromium instead (e.g. CHROMIUM_PATH=/usr/bin/chromium-browser).
    launchOptions: process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {},
  },
  webServer: [
    {
      command: "go run ./cmd/context-lab",
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      url: "http://127.0.0.1:3100/api/health",
      env: {
        CONTEXT_LAB_PORT: "3100",
        CONTEXT_LAB_DATA: mkdtempSync(join(tmpdir(), "context-lab-e2e-")),
        // Keep the suite hermetic: without this the runner falls back to
        // whatever LMTX happens to be on the machine, and two specs that assert
        // "no compiler yet" pass or fail depending on the host.
        CONTEXT_LAB_CONTEXT_ROOT: join(tmpdir(), "context-lab-e2e-no-lmtx"),
      },
      reuseExistingServer: false,
      timeout: 30000,
    },
    // Second instance with sign-in enforced, so the setup/login flow is
    // exercised against a real server rather than only in Go unit tests.
    {
      command: "go run ./cmd/context-lab",
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      url: "http://127.0.0.1:3101/api/health",
      env: {
        CONTEXT_LAB_PORT: "3101",
        CONTEXT_LAB_DATA: mkdtempSync(join(tmpdir(), "context-lab-auth-e2e-")),
        CONTEXT_LAB_AUTH: "1",
      },
      reuseExistingServer: false,
      timeout: 30000,
    },
  ],
});
