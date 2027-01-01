---
title: Testing
---

Our goal is to build a high-quality product by focusing equally on robust architecture, smooth UI/UX design, and accessible experiences. By combining these elements, we aim to deliver a stable, reliable, and user-friendly platform.

Maintaining product quality is an ongoing process that requires consistent effort. To prevent quality degradation over time, we have established a comprehensive testing strategy that includes the following components:

1. **PHP Backend Testing**
    - We use several levels of backend testing, including unit testing, integration testing and more. These tests ensure that each component works correctly and integrates seamlessly with others.

2. **Frontend Testing**
    - Our frontend tests focus on isolated End-to-End (E2E) testing, with most tests stubbing the backend. This allows us to validate the frontend functionality independently and comprehensively.

3. **System Testing**
    - We perform system testing to verify that the entire application works as expected. This includes ensuring that the Docker container initialises correctly, and confirming that the frontend and backend work together seamlessly.

4. **Visual Regression Testing**
    - These tests help us to quickly identify and fix visual inconsistencies, ensuring a consistent user interface and experience.

By combining these testing methods, we ensure that PILOS maintains its high quality standards and continues to meet user expectations.

## PHP Backend Testing with PHPUnit

The backend of PILOS is written in PHP and uses the Laravel framework.
Laravel provides a robust PHPUnit based testing system that allows us to test the application on different levels.
You can learn more about Laravel testing in the [official documentation](https://laravel.com/docs/11.x/testing).

To run the full test suite using a real BigBlueButton server you need to set the test server in the `.env` file:

```bash
BBB_TEST_SERVER_HOST=https://your-bbb-server.com/bigbluebutton/
BBB_TEST_SERVER_SECRET=your-secret
```

To run all the tests, you can use the following command:

```bash
./sail artisan test
```

You can also pass the following options to the `test` command:

- `--parallel` to run the tests in parallel
- `--coverage` to generate a code coverage report
- `--coverage-html <REPORT_DIR>` to generate a code coverage report in HTML format

### Coverage

Before you can run the tests with coverage, you need to enable `xdebug` and set its mode to `coverage` in the `.env` file:

```bash
ENABLE_XDEBUG=yes
XDEBUG_MODE=coverage
```

## Frontend Testing with Playwright

The frontend of PILOS is written in JavaScript and uses the Vue.js framework.
For testing Playwright is used. You can learn more about Playwright in the [official documentation](https://playwright.dev/docs/intro).

The tests stub the backend API requests with fixtures. This allows us to test the frontend in isolation and without the need for a running backend.
It also helps to simulate a lot of different edge cases and error scenarios.

### Installing Playwright

Use `./sail playwright` for the standard PILOS test environment. It runs both the test runner and the browsers in the official Playwright Docker image matching the installed `@playwright/test` version.
You only need Docker on the host. Install the project's npm dependencies through Sail.

```bash
./sail npm ci
```

Sail runs the tests with `compose.playwright.yml` and forwards test arguments to Playwright. It creates the shared `pilos-playwright` network automatically. Browsers reach your development app through the host of `APP_URL` (default `pilos.localhost`) and the system test app through `pilos.localhost:9080`. On Windows, use WSL2.

For development, you can also [run Playwright locally](#local-test-runs). IDE extensions such as the [Playwright extension for VS Code](https://playwright.dev/docs/getting-started-vscode) should work with a local installation.

### Running Playwright Tests

Build the frontend with `./sail npm run build` for faster test runs or start the development server with `./sail npm run dev`.

Run the frontend tests in headless mode with the default settings.

```bash
./sail playwright --project=frontend
```

By default, Playwright uses roughly half the available logical CPU cores. Use `--workers` to limit how many tests run in parallel. For example, the following command uses up to five workers.

```bash
./sail playwright --project=frontend --workers=5
```

In interactive mode, try fewer workers to keep the UI responsive. Run the following command and open http://localhost:5001 in your browser.

```bash
./sail playwright --project=frontend --project=frontend-firefox --ui --workers=2
```

If tests slow down or fail under load, try reducing the worker count. To reuse your preferred settings across runs, see [Local Configuration Overrides](#local-configuration-overrides).

Use `--last-failed` to rerun only the tests that failed in the previous run.

```bash
./sail playwright --project=frontend --last-failed
```

#### Running All Projects

To run all four projects (`frontend`, `frontend-firefox`, `visual` and `system`) in one go, start the [system test stack](#system-testing-with-playwright) first and omit `--project`.

```bash
./sail playwright --workers=5
```

**The `system` project still uses at most one worker, even with `--workers=5`.** Playwright applies both the global limit of five workers and the `workers: 1` limit for `system` in `playwright.config.js`.

### Coverage

The code coverage of the frontend tests is measured by the browser itself (V8, Chromium only) and mapped back to the sources, including the `<script>` of the Vue components, with source maps. The frontend must be built with source maps and without minification:

```bash
./sail npm run build -- --config vite.config.coverage.js
```

After that you can run the tests with coverage enabled. The report is created in the `coverage` directory (`lcov.info`, `coverage-final.json`) and a summary is printed:

```bash
COVERAGE=true ./sail playwright --project=frontend
```

Remember to build the frontend normally again (`./sail npm run build`) afterwards. The template of a Vue component is compiled to a render function, so only the script part is shown line by line.

## System Testing with Playwright

System tests are used to verify that the entire application operates as expected.

They run against the real backend and require `BBB_TEST_SERVER_HOST` and `BBB_TEST_SERVER_SECRET` to be set, as described in [PHP Backend Testing](#php-backend-testing-with-phpunit). Tests that start or join a meeting additionally require the configured BigBlueButton server to be reachable.

**Keep the `system` project at one worker (`workers: 1`).** Each test resets the shared database, so running tests in parallel can erase data another test is using.

Start the system test stack first.

```bash
./sail playwright system-stack up -d
```

Run the system tests in the Playwright UI.

```bash
./sail playwright --project=system --ui
```

Alternatively, run them headless.

```bash
./sail playwright --project=system
```

Stop the stack when you're done.

```bash
./sail playwright system-stack down
```

## Visual Regression Testing with Playwright

We aim to cover as much functionality as possible with our frontend tests. However, testing every aspect of the application can be challenging and sometimes simply not possible, e.g. layout shifts, canvas rendered charts, etc.

PILOS relies on several third-party libraries, such as UI components (PrimeVue), charts (Chart.js) and others. Frequent updates to these libraries require us to ensure that our application continues to look and behave as expected. To detect visual regressions we use the native screenshot comparison of [Playwright](https://playwright.dev/docs/test-snapshots).

The visual tests live in `tests/Playwright/visual` and are run with the `visual` project. Like the frontend tests they mock config, auth and page APIs, but they load English translations from the real `/api/v1/locale` API. The baseline screenshots are committed to the repository next to the tests (`__screenshots__`).

### Adding Screenshots in Tests

```javascript
await expect(page.getByTestId("chart")).toHaveScreenshot("chart.png");
```

### Baseline Environment

Fonts and anti-aliasing vary across operating systems. Create or update baselines only in the standard Docker environment using the following command.

```bash
./sail playwright --project=visual --update-snapshots
```

If a screenshot differs from the baseline, the test fails and the actual, expected and diff images are available in the `playwright-visual-results` artifact of the workflow run. Review the change and either fix the bug or update the baseline.

To run the visual tests locally, you can use the following command:

```bash
./sail playwright --project=visual
```

## Optional Playwright Workflows for Development

### Local Test Runs

:::warning

Local test runs are **unreliable for final verification** because results can differ from CI, even when the browsers run in Docker. Rerun the affected tests with `./sail playwright` if needed and update screenshots only in the [Docker baseline environment](#baseline-environment).

:::

To run tests locally from the terminal or your IDE, install Node.js and the project's npm dependencies. For system tests, start the [system test stack](#system-testing-with-playwright) first.

To use local browsers, install them on your host with `npx playwright install chromium firefox`. You can then run the frontend tests with `npx playwright test --project=frontend`.

#### IDE Extensions

IDE extensions can use your local Playwright installation to run and debug individual tests. For example, with the [Playwright extension for VS Code](https://playwright.dev/docs/getting-started-vscode) and local browsers, you can enable **Show Browser**, set breakpoints and select **Debug Test** to step through a test.

To customise the worker count or test timeout in VS Code, see [Local Configuration Overrides](#local-configuration-overrides).

#### Using Playwright Server

To use the browsers in Docker without installing them locally, start `./sail playwright --server` in a separate terminal. The test runner stays on your host and connects to the server at `ws://127.0.0.1:59323/`.

The Docker container has no graphical display, so this setup supports **headless runs only**. Features that open a browser window, including **Show Browser** and **Debug Test** in VS Code, require [local browsers](#local-test-runs).

When using the VS Code Playwright extension, disable **Show Browser**, add the following to your workspace settings (`.vscode/settings.json`) and use **Run Test**.

```json
{
    "playwright.env": {
        "PW_TEST_CONNECT_WS_ENDPOINT": "ws://127.0.0.1:59323/",
        "PW_TEST_CONNECT_EXPOSE_NETWORK": "*"
    }
}
```

Remove both variables to switch back to local browsers.

### Local Configuration Overrides

To save your preferred worker count and timeout, create `playwright.local.config.js` in the repository root. Git ignores this file.

```javascript
import { defineConfig } from "@playwright/test";
import config from "./playwright.config.js";

export default defineConfig(config, {
    workers: 3,
    timeout: 60_000,
});
```

This keeps the [one-worker limit for system tests](#running-all-projects). Pass `--config` to Sail or the local Playwright CLI to use your settings.

```bash
./sail playwright --config=playwright.local.config.js --project=frontend
```

In **VS Code**, click the gear icon in the Playwright sidebar and enable only `playwright.local.config.js`.

See the [Playwright configuration reference](https://playwright.dev/docs/api/class-testconfig) for more options.
