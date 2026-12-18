import { mergeTests } from "@playwright/test";
import { test as roleControllerTest } from "../support/fixtures/roleController.js";
import { test as permissionControllerTest } from "../support/fixtures/permissionController.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";
import { expectLoginRedirect } from "../support/authRedirects.js";
import { mockApiRequest, serverError, modelNotFound } from "../support/api.js";

const test = mergeTests(roleControllerTest, permissionControllerTest);

test.use({ authenticated: true });

test.describe("Admin roles index role actions", () => {
  test.beforeEach(async ({ page, currentUserResponse }) => {
    currentUserResponse.data.permissions = [
      "admin.view",
      "roles.viewAny",
      "roles.view",
      "roles.update",
      "roles.create",
      "roles.delete",
    ];

    await page.goto("/admin/roles");
    await expect(page.getByTestId("role-item")).toHaveCount(3);
  });

  test.describe("delete role", () => {
    test.beforeEach(async ({ page }) => {
      await expect(page.getByTestId("roles-delete-dialog")).toHaveCount(0);

      await page
        .getByTestId("role-item")
        .nth(2)
        .getByTestId("roles-delete-button")
        .click();

      await expect(page.getByTestId("roles-delete-dialog")).toBeVisible();
    });

    test("deletes the role and refreshes the list after confirmation", async ({
      page,
      rolesResponse,
      getRolesApiMock,
    }) => {
      const dialog = page.getByTestId("roles-delete-dialog");

      await test.step("shows the delete confirmation for the selected role", async () => {
        await expect(dialog).toContainText("admin.roles.delete.title");
        await expect(dialog).toContainText(
          'admin.roles.delete.confirm_{"name":"Students"}',
        );
      });

      const deleteRoleApiMock = await mockApiRequest(
        page,
        "DELETE",
        "roles/3",
        {
          status: 204,
          hold: true,
        },
      );
      // The list after the role was deleted
      rolesResponse.data = rolesResponse.data.filter((role) => role.id !== 3);
      rolesResponse.meta.to = 2;
      rolesResponse.meta.total = 2;
      rolesResponse.meta.total_no_filter = 2;

      const rolesRequest = getRolesApiMock.waitForNextRequest();

      await expect(page.getByTestId("dialog-continue-button")).toHaveText(
        "app.yes",
      );

      await expect(page.getByTestId("dialog-cancel-button")).toHaveText(
        "app.no",
      );

      await page.getByTestId("dialog-continue-button").click();

      await test.step("disables the buttons while waiting for the response", async () => {
        await expect(page.getByTestId("dialog-cancel-button")).toBeDisabled();
        await expect(page.getByTestId("dialog-continue-button")).toBeDisabled();
      });

      await deleteRoleApiMock.release();

      await test.step("refreshes the list after deletion", async () => {
        await rolesRequest;

        await expect(page.getByTestId("role-item")).toHaveCount(2);
        await expect(page.getByTestId("roles-delete-dialog")).toHaveCount(0);
      });
    });

    test("keeps the role on cancel and shows the selected role on reopening", async ({
      page,
    }) => {
      const dialog = page.getByTestId("roles-delete-dialog");

      await test.step("cancels the selected role deletion", async () => {
        await expect(dialog).toContainText("admin.roles.delete.title");
        await expect(dialog).toContainText(
          'admin.roles.delete.confirm_{"name":"Students"}',
        );

        await expect(page.getByTestId("dialog-cancel-button")).toHaveText(
          "app.no",
        );
        await page.getByTestId("dialog-cancel-button").click();

        await expect(dialog).toBeHidden();
        await expect(page.getByTestId("role-item")).toHaveCount(3);
      });

      await test.step("reopens the dialog for another role", async () => {
        await page
          .getByTestId("role-item")
          .nth(1)
          .getByTestId("roles-delete-button")
          .click();

        await expect(dialog).toBeVisible();
        await expect(dialog).toContainText("admin.roles.delete.title");
        await expect(dialog).toContainText(
          'admin.roles.delete.confirm_{"name":"Staff"}',
        );

        await page.getByTestId("dialog-cancel-button").click();

        await expect(dialog).toBeHidden();
        await expect(page.getByTestId("role-item")).toHaveCount(3);
      });
    });

    test("500 error keeps the dialog open", async ({ page }) => {
      await mockApiRequest(page, "DELETE", "roles/3", serverError());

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
      await mockApiRequest(page, "DELETE", "roles/3", {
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

    test("404 error closes the deletion dialog and refreshes the role list", async ({
      page,
      rolesResponse,
    }) => {
      await mockApiRequest(
        page,
        "DELETE",
        "roles/3",
        modelNotFound("role", [3]),
      );
      rolesResponse.data = rolesResponse.data.filter((role) => role.id !== 3);
      rolesResponse.meta.to = 2;
      rolesResponse.meta.total = 2;
      rolesResponse.meta.total_no_filter = 2;

      await page.getByTestId("dialog-continue-button").click();

      await expectToastAndClose(page, [
        'app.flash.model_not_found.title_{"model":"app.model.role"}',
        'app.flash.model_not_found.details_{"ids":"3"}',
      ]);
      await expect(page.getByTestId("roles-delete-dialog")).toHaveCount(0);
      await expect(page.getByTestId("role-item")).toHaveCount(2);
    });

    test("401 error redirects role deletion to login", async ({ page }) => {
      await mockApiRequest(page, "DELETE", "roles/3", { status: 401 });

      await page.getByTestId("dialog-continue-button").click();

      await expectLoginRedirect(page, "/admin/roles");
    });
  });

  test("opens the role creation page", async ({ page }) => {
    await page.getByTestId("roles-add-button").click();
    await expect(page).toHaveURL(/\/admin\/roles\/new/);
  });

  test("opens the role editor", async ({ page }) => {
    await page
      .getByTestId("role-item")
      .nth(1)
      .getByTestId("roles-edit-button")
      .click();
    await expect(page).toHaveURL(/\/admin\/roles\/2\/edit/);
  });

  test("opens the role details", async ({ page }) => {
    await page
      .getByTestId("role-item")
      .nth(1)
      .getByTestId("roles-view-button")
      .click();
    await expect(page).toHaveURL(/\/admin\/roles\/2$/);
  });
});
