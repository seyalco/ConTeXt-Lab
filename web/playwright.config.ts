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
  },
  webServer: {
    command: "go run ./cmd/context-lab",
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    url: "http://127.0.0.1:3100/api/health",
    env: {
      CONTEXT_LAB_PORT: "3100",
      CONTEXT_LAB_DATA: mkdtempSync(join(tmpdir(), "context-lab-e2e-")),
    },
    reuseExistingServer: false,
    timeout: 30000,
  },
});
