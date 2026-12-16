import { mergeTests } from "@playwright/test";
import { test as serverPoolControllerTest } from "../support/fixtures/serverPoolController.js";
import { test as serverControllerTest } from "../support/fixtures/serverController.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";
import {
  testVisitAsUnauthenticated,
  expectLoginRedirect,
} from "../support/authRedirects.js";
import { expectAdminBreadcrumbs } from "../support/admin.js";
import { serverError, modelNotFound } from "../support/api.js";

const test = mergeTests(serverPoolControllerTest, serverControllerTest);

test.use({ authenticated: true });

test.describe("Admin server pools view", () => {
  test.beforeEach(async ({ currentUserResponse }) => {
    currentUserResponse.data.permissions = [
      "admin.view",
      "serverPools.viewAny",
      "serverPools.view",
    ];
  });

  test("redirects unauthenticated users to login", async ({ page }) => {
    await testVisitAsUnauthenticated(page, "/admin/server_pools/1");
  });

  test("redirects to the home page without permission to view server pools", async ({
    page,
    currentUserResponse,
  }) => {
    currentUserResponse.data.permissions = [
      "admin.view",
      "serverPools.viewAny",
    ];

    await page.goto("/admin/server_pools/1");

    await expectToastAndClose(page, "app.flash.unauthorized");

    await expect(page).toHaveURL((url) => url.pathname === "/");
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.locator("h1")).toContainText("home.title");
  });

  test("shows initial server pool loading state", async ({
    page,
    serverPoolResponse,
    getServerPoolApiMock,
  }) => {
    getServerPoolApiMock.respondWith({
      json: serverPoolResponse,
      hold: true,
    });
    await page.goto("/admin/server_pools/1");

    await expect(
      page.getByRole("heading", { name: "admin.title" }),
    ).toBeVisible();
    await expect(page.getByTestId("overlay")).toBeVisible();
    for (const button of ["cancel-edit", "edit", "delete", "save"]) {
      await expect(
        page.getByTestId(`server-pools-${button}-button`),
      ).toHaveCount(0);
    }

    await getServerPoolApiMock.release();

    await expect(page.getByTestId("overlay")).toBeHidden();
    await expect(
      page.getByTestId("server-pools-cancel-edit-button"),
    ).toHaveCount(0);
    await expect(page.getByTestId("server-pools-edit-button")).toHaveCount(0);
    await expect(page.getByTestId("server-pools-delete-button")).toHaveCount(0);
    await expect(page.getByTestId("server-pools-save-button")).toHaveCount(0);
  });

  test("shows the server pool and its servers read-only", async ({ page }) => {
    await page.goto("/admin/server_pools/1");

    await expect(page.getByTestId("name-field")).toBeVisible();
    await expect(page.getByTestId("overlay")).toHaveCount(0);
    for (const button of ["cancel-edit", "edit", "delete", "save"]) {
      await expect(
        page.getByTestId(`server-pools-${button}-button`),
      ).toHaveCount(0);
    }

    await test.step("shows breadcrumbs", async () => {
      await expectAdminBreadcrumbs(
        page,
        "admin.breadcrumbs.server_pools.index",
        'admin.breadcrumbs.server_pools.view_{"name":"Test"}',
      );
    });

    await test.step("shows disabled name and description", async () => {
      const nameField = page.getByTestId("name-field");
      await expect(nameField).toBeVisible();
      await expect(nameField).toContainText("app.model_name");
      await expect(nameField.locator("#name")).toHaveValue("Test");
      await expect(nameField.locator("#name")).toBeDisabled();

      const descriptionField = page.getByTestId("description-field");
      await expect(descriptionField).toBeVisible();
      await expect(descriptionField).toContainText("app.description");
      await expect(descriptionField.locator("#description")).toHaveValue(
        "Pool for testing",
      );
      await expect(descriptionField.locator("#description")).toBeDisabled();
    });

    await test.step("shows disabled servers without remove buttons", async () => {
      const serverField = page.getByTestId("server-field");
      await expect(serverField).toBeVisible();
      await expect(serverField).toContainText("app.servers");

      const dropdown = serverField.getByTestId("server-dropdown");
      await expect(dropdown).toHaveClass(/multiselect--disabled/);
      const chips = dropdown.getByTestId("server-chip");
      await expect(chips).toHaveCount(2);
      await expect(chips.nth(0)).toContainText("Server 01");
      await expect(chips.nth(1)).toContainText("Server 02");
      await expect(chips.getByTestId("remove-server-button")).toHaveCount(0);
    });

    await test.step("hides all action buttons", async () => {
      for (const button of ["cancel-edit", "edit", "delete", "save"]) {
        await expect(
          page.getByTestId(`server-pools-${button}-button`),
        ).toHaveCount(0);
      }
    });
  });

  test("shows only the edit button with update permission", async ({
    page,
    currentUserResponse,
  }) => {
    currentUserResponse.data.permissions = [
      "admin.view",
      "servers.viewAny",
      "serverPools.viewAny",
      "serverPools.view",
      "serverPools.update",
    ];

    await page.goto("/admin/server_pools/1");

    const editButton = page.getByTestId("server-pools-edit-button");
    await expect(editButton).toBeVisible();
    await expect(editButton).toBeEnabled();
    await expect(editButton).toHaveText("app.edit");
    await expect(editButton).toHaveAttribute(
      "href",
      "/admin/server_pools/1/edit",
    );
    await expect(
      page.getByTestId("server-pools-cancel-edit-button"),
    ).toHaveCount(0);
    await expect(page.getByTestId("server-pools-delete-button")).toHaveCount(0);
    await expect(page.getByTestId("server-pools-save-button")).toHaveCount(0);
  });

  test("shows edit and delete buttons with delete permission", async ({
    page,
    currentUserResponse,
  }) => {
    currentUserResponse.data.permissions = [
      "admin.view",
      "servers.viewAny",
      "serverPools.viewAny",
      "serverPools.view",
      "serverPools.update",
      "serverPools.create",
      "serverPools.delete",
    ];

    await page.goto("/admin/server_pools/1");

    const editButton = page.getByTestId("server-pools-edit-button");
    await expect(editButton).toBeVisible();
    await expect(editButton).toBeEnabled();
    await expect(editButton).toHaveText("app.edit");
    await expect(editButton).toHaveAttribute(
      "href",
      "/admin/server_pools/1/edit",
    );
    const deleteButton = page.getByTestId("server-pools-delete-button");
    await expect(deleteButton).toBeVisible();
    await expect(deleteButton).toBeEnabled();
    await expect(
      page.getByTestId("server-pools-cancel-edit-button"),
    ).toHaveCount(0);
    await expect(page.getByTestId("server-pools-save-button")).toHaveCount(0);
  });

  test.describe("loading errors", () => {
    test("500 error shows an overlay and can be retried", async ({
      page,
      serverPoolResponse,
      getServerPoolApiMock,
    }) => {
      getServerPoolApiMock.respondWith(serverError());

      await page.goto("/admin/server_pools/1");

      await expect(page.getByTestId("overlay")).toBeVisible();
      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);

      getServerPoolApiMock.respondWith({
        json: serverPoolResponse,
      });
      const retryButton = page.getByTestId("loading-retry-button");
      await expect(retryButton).toBeVisible();
      await expect(retryButton).toHaveText("app.reload");
      await retryButton.click();

      await expect(page.locator("#name")).toHaveValue("Test");
      await expect(page.getByTestId("overlay")).toHaveCount(0);
      await expect(retryButton).toHaveCount(0);
    });

    test("404 error redirects to the server-pool index", async ({
      page,
      getServerPoolsApiMock,
      getServerPoolApiMock,
    }) => {
      getServerPoolApiMock.respondWith(modelNotFound("server_pool", [1]));

      const serverPoolsRequest = getServerPoolsApiMock.waitForNextRequest();
      await page.goto("/admin/server_pools/1");

      await expect(page).toHaveURL(/\/admin\/server_pools$/);
      await serverPoolsRequest;
      await expectToastAndClose(page, [
        'app.flash.model_not_found.title_{"model":"app.model.server_pool"}',
        'app.flash.model_not_found.details_{"ids":"1"}',
      ]);
    });

    test("401 error redirects to login from the server-pool details page", async ({
      page,
      getServerPoolApiMock,
    }) => {
      getServerPoolApiMock.respondWith({
        status: 401,
      });

      await page.goto("/admin/server_pools/1");

      await expectLoginRedirect(page, "/admin/server_pools/1");
    });
  });
});
