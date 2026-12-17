import { defineConfig, devices } from "@playwright/test";
import "dotenv/config";

const baseURL = process.env.APP_URL || "http://pilos.localhost";
const isDocker = process.env.PLAYWRIGHT_DOCKER === "true";
const browserServerPort = 59323;

/**
 * Visual tests use Playwright's native screenshot comparison (expect(...).toHaveScreenshot()).
 * Baselines are committed and must be created/updated with the same Linux environment as CI:
 *   tools/playwright-docker.sh --project=visual --update-snapshots
 *
 * Projects group the suites (frontend, visual, system) and browsers.
 * Run the suites in Docker with tools/playwright-docker.sh:
 *   tools/playwright-docker.sh --project=frontend            Chrome for Testing (default for development)
 *   tools/playwright-docker.sh --project=frontend-firefox    Firefox
 *   tools/playwright-docker.sh                               everything
 */
export default defineConfig({
  // Browsers treat *.localhost as loopback. Forward requests through the runner
  // so the container's /etc/hosts mappings resolve them to the Docker host.
  webServer: isDocker
    ? {
        command: `node_modules/.bin/playwright run-server --host 127.0.0.1 --port ${browserServerPort}`,
        url: `http://127.0.0.1:${browserServerPort}/`,
        timeout: 30_000,
      }
    : undefined,
  outputDir: "tests/Playwright/test-results",
  // Host runs (including VS Code) compare against the shared Linux baselines
  // without creating missing screenshots by default.
  updateSnapshots: isDocker ? "default" : "none",
  snapshotPathTemplate:
    "{testDir}/__screenshots__/{testFilePath}/{arg}{-projectName}{ext}",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Retries are enabled on CI to absorb infrastructure hiccups. Tests that only pass on a retry are reported as "flaky"
  // (GitHub annotation + HTML report). Set `failOnFlakyTests: true` to turn them into failures instead.
  retries: process.env.CI ? 2 : 0,
  failOnFlakyTests: false,
  // Code coverage (opt-in): the report is created after the run, see tests/Playwright/support/coverage.js
  globalSetup: process.env.COVERAGE
    ? "./tests/Playwright/support/coverage-setup.js"
    : undefined,
  // On CI: one line per test with its duration (list), annotations on failures (github) and the HTML report as artifact
  reporter: process.env.CI
    ? [["list"], ["github"], ["html", { open: "never" }]]
    : "list",
  // Print the slowest test files at the end of the run
  reportSlowTests: { max: 10, threshold: 30_000 },

  use: {
    baseURL,
    connectOptions: isDocker
      ? {
          wsEndpoint: `ws://127.0.0.1:${browserServerPort}/`,
          exposeNetwork: "*",
        }
      : undefined,
    timezoneId: "America/New_York",
    locale: "en-US",
    reducedMotion: "reduce",
    // Use `data-test` attributes for page.getByTestId()
    testIdAttribute: "data-test",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },

  projects: [
    {
      name: "frontend",
      testDir: "tests/Playwright/frontend",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: "frontend-firefox",
      testDir: "tests/Playwright/frontend",
      use: {
        ...devices["Desktop Firefox"],
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: "visual",
      testDir: "tests/Playwright/visual",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
        // Do not mock locale; load English from the real API
        mockLocale: false,
      },
    },
    {
      // All tests share one database that is reset before every test.
      name: "system",
      testDir: "tests/Playwright/system",
      fullyParallel: false,
      workers: 1,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
        // Real stack started with compose.test.yml
        baseURL: "http://pilos.localhost:9080",
      },
    },
  ],
});
