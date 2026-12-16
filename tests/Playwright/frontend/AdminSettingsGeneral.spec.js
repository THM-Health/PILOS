import { mergeTests } from "@playwright/test";
import { test as settingsControllerTest } from "../support/fixtures/settingsController.js";
import { test as timezonesTest } from "../support/fixtures/timezones.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";
import {
  testVisitAsUnauthenticated,
  expectLoginRedirect,
} from "../support/authRedirects.js";
import { expectAdminBreadcrumbs } from "../support/admin.js";
import { serverError } from "../support/api.js";

const test = mergeTests(settingsControllerTest, timezonesTest);

test.describe("Admin settings general", () => {
  test.use({ authenticated: true });

  test.beforeEach(async ({ currentUserResponse }) => {
    currentUserResponse.data.permissions = [
      "admin.view",
      "settings.viewAny",
      "settings.update",
    ];
  });

  test("redirects unauthenticated users to login", async ({ page }) => {
    await testVisitAsUnauthenticated(page, "/admin/settings");
  });

  test("redirects to the home page without permission to view settings", async ({
    page,
    currentUserResponse,
  }) => {
    currentUserResponse.data.permissions = ["admin.view"];

    await page.goto("/admin/settings");

    await expectToastAndClose(page, "app.flash.unauthorized");

    // Check if welcome page is shown
    await expect(page.locator("h1")).toContainText("home.title");
    await expect(page).toHaveURL((url) => url.pathname === "/");
  });

  test("loading state with view permission only", async ({
    page,
    currentUserResponse,
    settingsResponse,
    getSettingsApiMock,
  }) => {
    currentUserResponse.data.permissions = ["admin.view", "settings.viewAny"];
    getSettingsApiMock.respondWith({ json: settingsResponse, hold: true });

    await page.goto("/admin/settings");

    await expect(
      page.getByRole("heading", { name: "admin.title" }),
    ).toBeVisible();
    await expect(page.getByTestId("overlay")).toBeVisible();
    await expect(page.getByTestId("settings-save-button")).toHaveCount(0);

    await getSettingsApiMock.release();
    await expect(page.getByTestId("overlay")).toBeHidden();
    await expect(page.getByTestId("application-name-field")).toBeVisible();
    await expect(page.locator("#application-name")).toBeDisabled();
    await expect(page.getByTestId("settings-save-button")).toHaveCount(0);
  });

  test("shows breadcrumbs and hides saving with view permission only", async ({
    page,
    currentUserResponse,
  }) => {
    currentUserResponse.data.permissions = ["admin.view", "settings.viewAny"];
    await page.goto("/admin/settings");

    await expect(page.getByTestId("overlay")).toBeHidden();
    await expectAdminBreadcrumbs(page, "admin.breadcrumbs.settings");
    await expect(page.getByTestId("settings-save-button")).toHaveCount(0);
  });

  test("loading state with edit permission", async ({
    page,
    settingsResponse,
    getSettingsApiMock,
  }) => {
    getSettingsApiMock.respondWith({ json: settingsResponse, hold: true });

    await page.goto("/admin/settings");

    await expect(
      page.getByRole("heading", { name: "admin.title" }),
    ).toBeVisible();
    await expect(page.getByTestId("overlay")).toBeVisible();
    await expect(page.getByTestId("settings-save-button")).toBeDisabled();
    await expect(page.getByTestId("settings-save-button")).toContainText(
      "app.save",
    );

    await getSettingsApiMock.release();
    await expect(page.getByTestId("overlay")).toBeHidden();
    await expect(page.locator("#application-name")).toBeEnabled();
    await expect(page.getByTestId("settings-save-button")).toBeEnabled();
  });

  test("shows breadcrumbs with edit permission", async ({ page }) => {
    await page.goto("/admin/settings");

    await expect(page.getByTestId("overlay")).toBeHidden();
    await expectAdminBreadcrumbs(page, "admin.breadcrumbs.settings");
  });

  test.describe("load settings errors", () => {
    test("500 error shows retry feedback for settings", async ({
      page,
      getSettingsApiMock,
      settingsResponse,
    }) => {
      await test.step("server error shows toast, overlay and retry button", async () => {
        getSettingsApiMock.respondWith(serverError());

        await page.goto("/admin/settings");

        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);
        await expect(page.getByTestId("overlay")).toBeVisible();
        await expect(page.getByTestId("loading-retry-button")).toHaveText(
          "app.reload",
        );
      });

      await test.step("retry after server error loads the settings", async () => {
        getSettingsApiMock.respondWith({ json: settingsResponse });
        await page.getByTestId("loading-retry-button").click();

        await expect(page.getByTestId("overlay")).toBeHidden();
        await expect(page.getByTestId("loading-retry-button")).toBeHidden();
        await expect(page.getByTestId("settings-save-button")).toBeEnabled();
      });
    });

    test("401 error redirects settings requests to login", async ({
      page,
      getSettingsApiMock,
    }) => {
      getSettingsApiMock.respondWith({ status: 401 });

      await page.goto("/admin/settings");

      await expectLoginRedirect(page, "/admin/settings");
    });
  });

  test.describe("load timezones errors", () => {
    test("500 error shows retry feedback for timezone options", async ({
      page,
      getTimezonesApiMock,
      timezonesResponse,
    }) => {
      await test.step("server error disables timezone selection", async () => {
        getTimezonesApiMock.respondWith(serverError());
        await page.goto("/admin/settings");
        const dropdown = page.getByTestId("timezone-dropdown");

        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);

        await expect(dropdown).toHaveText("admin.settings.default_timezone");
        await expect(dropdown.locator(".p-select-label")).toHaveAttribute(
          "aria-disabled",
          "true",
        );
      });

      await test.step("reload timezones after error", async () => {
        getTimezonesApiMock.respondWith({ json: timezonesResponse });
        await page.getByTestId("timezone-reload-button").click();

        const dropdown = page.getByTestId("timezone-dropdown");
        await expect(dropdown).toHaveText("UTC");
        await expect(dropdown.locator(".p-select-label")).not.toHaveAttribute(
          "aria-disabled",
          "true",
        );

        await dropdown.click();

        const options = page.getByTestId("timezone-dropdown-option");
        await expect(options).toHaveText([
          "America/New_York",
          "Australia/Sydney",
          "Europe/Berlin",
          "UTC",
        ]);
        await expect(options.nth(3)).toHaveAttribute("aria-selected", "true");
      });
    });

    test("401 error redirects timezone requests to login", async ({
      page,
      getTimezonesApiMock,
    }) => {
      getTimezonesApiMock.respondWith({ status: 401 });

      await page.goto("/admin/settings");

      await expectLoginRedirect(page, "/admin/settings");
    });
  });
});
