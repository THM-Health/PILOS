import { mergeTests } from "@playwright/test";
import { test as roleControllerTest } from "../support/fixtures/roleController.js";
import { test as permissionControllerTest } from "../support/fixtures/permissionController.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";
import { checkPermissionGroup } from "../support/admin.js";
import { expectLoginRedirect } from "../support/authRedirects.js";
import { mockApiRequest, serverError, modelNotFound } from "../support/api.js";

const test = mergeTests(roleControllerTest, permissionControllerTest);

test.describe("Admin roles view role actions", () => {
  test.use({ authenticated: true });

  test.beforeEach(async ({ currentUserResponse }) => {
    currentUserResponse.data.permissions = [
      "admin.view",
      "roles.viewAny",
      "roles.view",
      "roles.update",
      "roles.create",
      "roles.delete",
    ];
  });

  test.describe("delete role", () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/admin/roles/2");

      await expect(page.locator("#name")).toHaveValue("Staff");
      await expect(page.getByTestId("roles-delete-dialog")).toHaveCount(0);

      await page.getByTestId("roles-delete-button").click();

      await expect(page.getByTestId("roles-delete-dialog")).toBeVisible();
    });

    test("deletes the role and returns to the index after confirmation", async ({
      page,
      rolesResponse,
    }) => {
      const deleteRoleApiMock = await mockApiRequest(
        page,
        "DELETE",
        "roles/2",
        {
          status: 204,
          hold: true,
        },
      );

      // The list after the role was deleted
      rolesResponse.data = rolesResponse.data.filter((role) => role.id !== 2);
      rolesResponse.meta.to = 2;
      rolesResponse.meta.total = 2;
      rolesResponse.meta.total_no_filter = 2;

      const dialog = page.getByTestId("roles-delete-dialog");

      await test.step("shows the delete confirmation for the selected role", async () => {
        await expect(dialog).toContainText("admin.roles.delete.title");
        await expect(dialog).toContainText(
          'admin.roles.delete.confirm_{"name":"Staff"}',
        );
      });

      await expect(page.getByTestId("dialog-continue-button")).toHaveText(
        "app.yes",
      );

      await expect(page.getByTestId("dialog-cancel-button")).toHaveText(
        "app.no",
      );

      await page.getByTestId("dialog-continue-button").click();

      await test.step("disables the buttons while the request is pending", async () => {
        await expect(page.getByTestId("dialog-cancel-button")).toBeDisabled();
        await expect(page.getByTestId("dialog-continue-button")).toBeDisabled();
      });

      await deleteRoleApiMock.release();

      await test.step("redirects after deleting the role", async () => {
        await expect(page).toHaveURL(/\/admin\/roles$/);
        await expect(page.getByTestId("role-item")).toHaveCount(2);
        await expect(dialog).toHaveCount(0);
      });
    });

    test("500 error keeps the dialog open", async ({ page }) => {
      await mockApiRequest(page, "DELETE", "roles/2", serverError());

      await page.getByTestId("dialog-continue-button").click();

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);
      await expect(page.getByTestId("roles-delete-dialog")).toBeVisible();
    });

    test("464 error keeps role deletion open while users remain linked", async ({
      page,
    }) => {
      await mockApiRequest(page, "DELETE", "roles/2", {
        status: 464,
        json: {
          message:
            "The role is linked to users and therefore it can't be deleted!",
        },
      });

      await page.getByTestId("dialog-continue-button").click();

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"The role is linked to users and therefore it can\'t be deleted!"}',
        'app.flash.server_error.error_code_{"statusCode":464}',
      ]);
      await expect(page.getByTestId("roles-delete-dialog")).toBeVisible();
    });

    test("404 error redirects to the roles index", async ({ page }) => {
      await mockApiRequest(
        page,
        "DELETE",
        "roles/2",
        modelNotFound("role", [2]),
      );

      await page.getByTestId("dialog-continue-button").click();

      await expect(page).toHaveURL(/\/admin\/roles$/);
      await expectToastAndClose(page, [
        'app.flash.model_not_found.title_{"model":"app.model.role"}',
        'app.flash.model_not_found.details_{"ids":"2"}',
      ]);
    });

    test("401 error redirects role deletion to login", async ({ page }) => {
      await mockApiRequest(page, "DELETE", "roles/2", { status: 401 });

      await page.getByTestId("dialog-continue-button").click();

      await expectLoginRedirect(page, "/admin/roles/2");
    });
  });

  test.describe("switch between edit and view", () => {
    // [permission, explicit, included] in the order of the permission list, state of the unchanged role
    const pristinePermissions = [
      ["rooms.create", true, true],
      ["rooms.viewAll", true, true],
      ["rooms.manage", false, false],
      ["meetings.viewAny", true, true],
      ["admin.view", false, true],
      ["settings.viewAny", false, false],
      ["settings.update", false, false],
      ["system.monitor", false, false],
      ["users.viewAny", true, true],
      ["users.view", false, false],
      ["users.update", false, false],
      ["users.create", false, false],
      ["users.delete", false, false],
      ["users.updateOwnAttributes", false, false],
      ["roles.viewAny", false, true],
      ["roles.view", false, false],
      ["roles.update", false, false],
      ["roles.create", false, false],
      ["roles.delete", false, false],
      ["roomTypes.view", false, true],
      ["roomTypes.update", true, true],
      ["roomTypes.create", true, true],
      ["roomTypes.delete", true, true],
      ["servers.viewAny", false, false],
      ["servers.view", false, false],
      ["servers.update", false, false],
      ["servers.create", false, false],
      ["servers.delete", false, false],
      ["serverPools.viewAny", false, true],
      ["serverPools.view", false, false],
      ["serverPools.update", false, false],
      ["serverPools.create", false, false],
      ["serverPools.delete", false, false],
    ];

    test("discards changes and returns to the role view on cancel", async ({
      page,
    }) => {
      await page.goto("/admin/roles/2/edit");

      await test.step("changes the role settings and permissions", async () => {
        await expect(page.locator("#name")).toHaveValue("Staff");
        await page.locator("#name").fill("Staff 2");

        await expect(page.locator("#default")).toBeChecked();
        await expect(page.locator("#unlimited")).not.toBeChecked();
        await expect(page.locator("#room-limit")).toHaveCount(0);
        await expect(page.locator("#custom")).not.toBeChecked();
        await page.locator("#custom").click();
        await expect(page.locator("#room-limit")).toHaveValue("0");
        await page.locator("#room-limit").fill("10");

        // Check each permission before it is toggled
        for (const [index, [permission, explicit, included]] of [
          ...pristinePermissions.entries(),
        ]) {
          let includedBefore = included;
          if (permission === "users.updateOwnAttributes") {
            includedBefore = true;
          } else if (permission === "serverPools.viewAny") {
            includedBefore = false;
          }
          await checkPermissionGroup(
            page,
            index,
            permission,
            explicit,
            includedBefore,
            false,
          );
          const id = permission
            .replace(/([a-z])([A-Z])/g, "$1_$2")
            .toLowerCase();
          await page.locator(`[id="${id}"]`).click();
        }

        // Check that save button is shown
        await expect(page.getByTestId("roles-save-button")).toBeVisible();
        await expect(page.getByTestId("roles-save-button")).toBeEnabled();
      });

      await test.step("cancels editing and returns to the view", async () => {
        await page.getByTestId("roles-cancel-edit-button").click();

        await expect(page).toHaveURL(/\/admin\/roles\/2$/);
      });

      await test.step("shows the original values read-only", async () => {
        await expect(page.locator("#name")).toHaveValue("Staff");
        await expect(page.locator("#name")).toBeDisabled();
        await expect(page.locator("#default")).toBeChecked();
        await expect(page.locator("#default")).toBeDisabled();
        await expect(page.locator("#unlimited")).not.toBeChecked();
        await expect(page.locator("#unlimited")).toBeDisabled();
        await expect(page.locator("#custom")).not.toBeChecked();
        await expect(page.locator("#custom")).toBeDisabled();
        await expect(page.locator("#room-limit")).toHaveCount(0);
        for (const [index, [permission, explicit, included]] of [
          ...pristinePermissions.entries(),
        ]) {
          await checkPermissionGroup(
            page,
            index,
            permission,
            explicit,
            included,
            true,
          );
        }

        // Check that save button is not visible
        await expect(page.getByTestId("roles-save-button")).toHaveCount(0);
      });
    });

    test("opens the role editor from the role view", async ({ page }) => {
      await page.goto("/admin/roles/2");

      await expect(page.locator("#name")).toHaveValue("Staff");
      await expect(page.getByTestId("roles-save-button")).toHaveCount(0);

      await page.getByTestId("roles-edit-button").click();

      // Check if redirect worked
      await expect(page).toHaveURL(/\/admin\/roles\/2\/edit$/);

      // Check that original values are shown
      await expect(page.locator("#name")).toHaveValue("Staff");
      await expect(page.locator("#name")).toBeEnabled();
      await expect(page.locator("#default")).toBeChecked();
      await expect(page.locator("#default")).toBeEnabled();
      await expect(page.locator("#unlimited")).not.toBeChecked();
      await expect(page.locator("#unlimited")).toBeEnabled();
      await expect(page.locator("#custom")).not.toBeChecked();
      await expect(page.locator("#custom")).toBeEnabled();
      await expect(page.locator("#room-limit")).toHaveCount(0);
      for (const [index, [permission, explicit, included]] of [
        ...pristinePermissions.entries(),
      ]) {
        await checkPermissionGroup(
          page,
          index,
          permission,
          explicit,
          included,
          false,
        );
      }

      // Check that save button is shown
      await expect(page.getByTestId("roles-save-button")).toBeVisible();
      await expect(page.getByTestId("roles-save-button")).toBeEnabled();
    });
  });
});
