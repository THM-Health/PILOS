import { mergeTests } from "@playwright/test";
import { test as roleControllerTest } from "../support/fixtures/roleController.js";
import { test as permissionControllerTest } from "../support/fixtures/permissionController.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";
import {
  mockApiRequest,
  validationErrors,
  serverError,
  modelNotFound,
} from "../support/api.js";
import { readTestData } from "../support/testData.js";
import {
  checkPermissionGroup,
  expectAdminBreadcrumbs,
} from "../support/admin.js";
import {
  testVisitAsUnauthenticated,
  expectLoginRedirect,
} from "../support/authRedirects.js";

const test = mergeTests(roleControllerTest, permissionControllerTest);

test.use({ authenticated: true });

test.describe("Admin roles edit", () => {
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

  test("redirects unauthenticated users to login", async ({ page }) => {
    await testVisitAsUnauthenticated(page, "/admin/roles/2/edit");
  });

  test("redirects to the home page without permission to edit roles", async ({
    page,
    currentUserResponse,
  }) => {
    currentUserResponse.data.permissions = [
      "admin.view",
      "roles.viewAny",
      "roles.view",
    ];

    await page.goto("/admin/roles/2/edit");

    await expectToastAndClose(page, "app.flash.unauthorized");

    // Check if welcome page is shown
    await expect(page.locator("h1")).toContainText("home.title");
    await expect(page).toHaveURL((url) => url.pathname === "/");
  });

  test.describe("loading and buttons", () => {
    test("shows initial role loading state", async ({
      page,
      roleResponse,
      getRoleApiMock,
    }) => {
      getRoleApiMock.respondWith({
        json: roleResponse,
        hold: true,
      });

      await page.goto("/admin/roles/2/edit");
      await expect(page.getByText("admin.title").first()).toBeVisible();

      // Check loading
      await expect(page.getByTestId("roles-save-button")).toBeDisabled();
      await expect(page.getByTestId("overlay")).toBeVisible();
      await expect(page.getByTestId("roles-cancel-edit-button")).toHaveCount(0);
      await expect(page.getByTestId("roles-edit-button")).toHaveCount(0);
      await expect(page.getByTestId("roles-delete-button")).toHaveCount(0);
      await expect(
        page.getByTestId("roles-room-limit-help-button"),
      ).toBeDisabled();

      await getRoleApiMock.release();

      await expect(page.getByTestId("overlay")).toBeHidden();
      await expect(page.getByTestId("roles-save-button")).toBeEnabled();
      await expect(
        page.getByTestId("roles-room-limit-help-button"),
      ).toBeEnabled();
    });

    test("shows buttons and breadcrumbs for the loaded role", async ({
      page,
    }) => {
      await page.goto("/admin/roles/2/edit");

      await expect(page.locator("#name")).toHaveValue("Staff");
      await expect(page.getByTestId("overlay")).toHaveCount(0);

      await test.step("buttons after loading", async () => {
        await expect(page.locator("#name")).toHaveValue("Staff");

        const cancelButton = page.getByTestId("roles-cancel-edit-button");
        await expect(cancelButton).toBeVisible();
        await expect(cancelButton).toHaveJSProperty("tagName", "A");
        await expect(cancelButton).toContainText("app.cancel_editing");
        await expect(cancelButton).toHaveAttribute("href", "/admin/roles/2");
        await expect(page.getByTestId("roles-edit-button")).toHaveCount(0);
        await expect(page.getByTestId("roles-delete-button")).toBeVisible();
        await expect(page.getByTestId("roles-delete-button")).toBeEnabled();
        await expect(page.getByTestId("roles-save-button")).toBeVisible();
        await expect(page.getByTestId("roles-save-button")).toBeEnabled();
        await expect(page.getByTestId("roles-save-button")).toContainText(
          "app.save",
        );
      });

      await test.step("breadcrumbs", async () => {
        await expect(page.locator("#name")).toHaveValue("Staff");

        await expectAdminBreadcrumbs(
          page,
          "admin.breadcrumbs.roles.index",
          'admin.breadcrumbs.roles.edit_{"name":"Staff"}',
        );
      });
    });

    test("buttons without delete permission", async ({
      page,
      currentUserResponse,
    }) => {
      currentUserResponse.data.permissions = [
        "admin.view",
        "roles.viewAny",
        "roles.view",
        "roles.update",
        "roles.create",
      ];

      await page.goto("/admin/roles/2/edit");
      await expect(page.locator("#name")).toHaveValue("Staff");

      const cancelButton = page.getByTestId("roles-cancel-edit-button");
      await expect(cancelButton).toBeVisible();
      await expect(cancelButton).toHaveJSProperty("tagName", "A");
      await expect(cancelButton).toContainText("app.cancel_editing");
      await expect(cancelButton).toHaveAttribute("href", "/admin/roles/2");
      await expect(page.getByTestId("roles-edit-button")).toHaveCount(0);
      await expect(page.getByTestId("roles-delete-button")).toHaveCount(0);
      await expect(page.getByTestId("roles-save-button")).toBeVisible();
      await expect(page.getByTestId("roles-save-button")).toBeEnabled();
      await expect(page.getByTestId("roles-save-button")).toContainText(
        "app.save",
      );
    });
  });

  test.describe("edit name and room limit", () => {
    test("room limit default state", async ({ page }) => {
      await page.goto("/admin/roles/2/edit");
      await expect(page.locator("#name")).toHaveValue("Staff");

      const field = page.getByTestId("room-limit-field");
      await expect(field).toBeVisible();
      await expect(field).toContainText("app.room_limit");

      const defaultField = field.getByTestId("room-limit-mode-default-field");
      await expect(defaultField).toBeVisible();
      await expect(defaultField).toContainText(
        'admin.roles.room_limit.default_{"value":"app.unlimited"}',
      );
      await expect(defaultField.locator("#default")).toBeChecked();
      await expect(defaultField.locator("#default")).toBeEnabled();

      const unlimitedField = field.getByTestId(
        "room-limit-mode-unlimited-field",
      );
      await expect(unlimitedField).toBeVisible();
      await expect(unlimitedField).toContainText("app.unlimited");
      await expect(unlimitedField.locator("#unlimited")).not.toBeChecked();
      await expect(unlimitedField.locator("#unlimited")).toBeEnabled();

      const customField = field.getByTestId("room-limit-mode-custom-field");
      await expect(customField).toBeVisible();
      await expect(customField).toContainText("admin.roles.room_limit.custom");
      await expect(customField.locator("#custom")).not.toBeChecked();
      await expect(customField.locator("#custom")).toBeEnabled();

      await expect(page.locator("#room-limit")).toHaveCount(0);
    });

    test("selects the unlimited room limit", async ({ page }) => {
      await page.goto("/admin/roles/2/edit");
      await expect(page.locator("#name")).toHaveValue("Staff");

      await page.locator("#unlimited").click();

      await expect(page.locator("#unlimited")).toBeChecked();
      await expect(page.locator("#default")).not.toBeChecked();
      await expect(page.locator("#custom")).not.toBeChecked();
      await expect(page.locator("#room-limit")).toHaveCount(0);
    });

    test("loaded role with unlimited room limit", async ({
      page,
      roleResponse,
    }) => {
      roleResponse.data.room_limit = -1;

      await page.goto("/admin/roles/2/edit");
      await expect(page.locator("#name")).toHaveValue("Staff");

      await expect(page.locator("#default")).not.toBeChecked();
      await expect(page.locator("#default")).toBeEnabled();
      await expect(page.locator("#unlimited")).toBeChecked();
      await expect(page.locator("#unlimited")).toBeEnabled();
      await expect(page.locator("#custom")).not.toBeChecked();
      await expect(page.locator("#custom")).toBeEnabled();
      await expect(page.locator("#room-limit")).toHaveCount(0);
    });

    test("loaded role with custom room limit", async ({
      page,
      roleResponse,
    }) => {
      roleResponse.data.room_limit = 5;

      await page.goto("/admin/roles/2/edit");
      await expect(page.locator("#name")).toHaveValue("Staff");

      await expect(page.locator("#default")).not.toBeChecked();
      await expect(page.locator("#default")).toBeEnabled();
      await expect(page.locator("#unlimited")).not.toBeChecked();
      await expect(page.locator("#unlimited")).toBeEnabled();
      await expect(page.locator("#custom")).toBeChecked();
      await expect(page.locator("#custom")).toBeEnabled();
      await expect(page.locator("#room-limit")).toBeVisible();
      await expect(page.locator("#room-limit")).toHaveValue("5");
    });

    test("restores the default room limit after selecting a custom limit", async ({
      page,
      roleResponse,
    }) => {
      roleResponse.data.room_limit = 5;

      await page.goto("/admin/roles/2/edit");
      await expect(page.locator("#room-limit")).toBeVisible();

      await page.locator("#default").click();

      await expect(page.locator("#default")).toBeChecked();
      await expect(page.locator("#room-limit")).toHaveCount(0);
    });
  });

  test.describe("permission list", () => {
    test("list header and categories", async ({ page }) => {
      await page.goto("/admin/roles/2/edit");
      await expect(page.locator("#name")).toHaveValue("Staff");

      await expect(
        page.getByText("admin.roles.permissions_title"),
      ).toBeVisible();

      const list = page.getByTestId("permission-list");
      await expect(list).toBeVisible();
      await expect(list).toContainText("admin.roles.permission_name");
      await expect(list).toContainText("admin.roles.permission_explicit");
      await expect(list).toContainText("admin.roles.permission_included");
      await expect(list.getByTestId("permission-category")).toHaveCount(11);
    });

    test.describe("with included permissions", () => {
      test("changes permissions in the rooms category", async ({ page }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        const category = page.getByTestId("permission-category").nth(0);
        await expect(category).toContainText(
          "admin.roles.permissions.rooms.title",
        );
        await expect(category.getByTestId("permission-group")).toHaveCount(3);

        for (const [index, [permission, explicit, included, disabled]] of [
          ["rooms.create", true, true, false],
          ["rooms.viewAll", true, true, false],
          ["rooms.manage", false, false, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            0 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }

        await page.locator("#rooms\\.manage").click();
        await page.locator("#rooms\\.create").click();
        await page.locator("#rooms\\.view_all").click();

        for (const [index, [permission, explicit, included, disabled]] of [
          ["rooms.create", false, true, false],
          ["rooms.viewAll", false, true, false],
          ["rooms.manage", true, true, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            0 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }
      });

      test("changes permissions in the meetings category", async ({ page }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        const category = page.getByTestId("permission-category").nth(1);
        await expect(category).toContainText(
          "admin.roles.permissions.meetings.title",
        );
        await expect(category.getByTestId("permission-group")).toHaveCount(1);

        for (const [index, [permission, explicit, included, disabled]] of [
          ["meetings.viewAny", true, true, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            3 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }

        await page.locator("#meetings\\.view_any").click();

        for (const [index, [permission, explicit, included, disabled]] of [
          ["meetings.viewAny", false, false, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            3 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }
      });

      test("changes permissions in the admin category", async ({ page }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        const category = page.getByTestId("permission-category").nth(2);
        await expect(category).toContainText(
          "admin.roles.permissions.admin.title",
        );
        await expect(category.getByTestId("permission-group")).toHaveCount(1);

        for (const [index, [permission, explicit, included, disabled]] of [
          ["admin.view", false, true, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            4 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }

        await page.locator("#admin\\.view").click();

        for (const [index, [permission, explicit, included, disabled]] of [
          ["admin.view", true, true, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            4 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }
      });

      test("changes permissions in the settings category", async ({ page }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        const category = page.getByTestId("permission-category").nth(3);
        await expect(category).toContainText(
          "admin.roles.permissions.settings.title",
        );
        await expect(category.getByTestId("permission-group")).toHaveCount(2);

        for (const [index, [permission, explicit, included, disabled]] of [
          ["settings.viewAny", false, false, false],
          ["settings.update", false, false, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            5 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }

        await page.locator("#settings\\.update").click();
        await page.locator("#settings\\.view_any").click();

        for (const [index, [permission, explicit, included, disabled]] of [
          ["settings.viewAny", true, true, false],
          ["settings.update", true, true, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            5 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }
      });

      test("changes permissions in the system category", async ({ page }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        const category = page.getByTestId("permission-category").nth(4);
        await expect(category).toContainText(
          "admin.roles.permissions.system.title",
        );
        await expect(category.getByTestId("permission-group")).toHaveCount(1);

        for (const [index, [permission, explicit, included, disabled]] of [
          ["system.monitor", false, false, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            7 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }

        await page.locator("#system\\.monitor").click();

        for (const [index, [permission, explicit, included, disabled]] of [
          ["system.monitor", true, true, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            7 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }
      });

      test("changes permissions in the users category", async ({ page }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        const category = page.getByTestId("permission-category").nth(5);
        await expect(category).toContainText(
          "admin.roles.permissions.users.title",
        );
        await expect(category.getByTestId("permission-group")).toHaveCount(6);

        for (const [index, [permission, explicit, included, disabled]] of [
          ["users.viewAny", true, true, false],
          ["users.view", false, false, false],
          ["users.update", false, false, false],
          ["users.create", false, false, false],
          ["users.delete", false, false, false],
          ["users.updateOwnAttributes", false, false, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            8 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }

        await page.locator("#users\\.update_own_attributes").click();
        await page.locator("#users\\.delete").click();
        await page.locator("#users\\.create").click();
        await page.locator("#users\\.update").click();
        await page.locator("#users\\.view").click();
        await page.locator("#users\\.view_any").click();

        for (const [index, [permission, explicit, included, disabled]] of [
          ["users.viewAny", false, true, false],
          ["users.view", true, true, false],
          ["users.update", true, true, false],
          ["users.create", true, true, false],
          ["users.delete", true, true, false],
          ["users.updateOwnAttributes", true, true, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            8 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }
      });

      test("changes permissions in the roles category", async ({ page }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        const category = page.getByTestId("permission-category").nth(6);
        await expect(category).toContainText(
          "admin.roles.permissions.roles.title",
        );
        await expect(category.getByTestId("permission-group")).toHaveCount(5);

        for (const [index, [permission, explicit, included, disabled]] of [
          ["roles.viewAny", false, true, false],
          ["roles.view", false, false, false],
          ["roles.update", false, false, false],
          ["roles.create", false, false, false],
          ["roles.delete", false, false, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            14 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }

        await page.locator("#roles\\.delete").click();
        await page.locator("#roles\\.create").click();
        await page.locator("#roles\\.update").click();
        await page.locator("#roles\\.view").click();
        await page.locator("#roles\\.view_any").click();

        for (const [index, [permission, explicit, included, disabled]] of [
          ["roles.viewAny", true, true, false],
          ["roles.view", true, true, false],
          ["roles.update", true, true, false],
          ["roles.create", true, true, false],
          ["roles.delete", true, true, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            14 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }
      });

      test("changes permissions in the room_types category", async ({
        page,
      }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        const category = page.getByTestId("permission-category").nth(7);
        await expect(category).toContainText(
          "admin.roles.permissions.room_types.title",
        );
        await expect(category.getByTestId("permission-group")).toHaveCount(4);

        for (const [index, [permission, explicit, included, disabled]] of [
          ["roomTypes.view", false, true, false],
          ["roomTypes.update", true, true, false],
          ["roomTypes.create", true, true, false],
          ["roomTypes.delete", true, true, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            19 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }

        await page.locator("#room_types\\.delete").click();
        await page.locator("#room_types\\.create").click();
        await page.locator("#room_types\\.update").click();
        await page.locator("#room_types\\.view").click();

        for (const [index, [permission, explicit, included, disabled]] of [
          ["roomTypes.view", true, true, false],
          ["roomTypes.update", false, false, false],
          ["roomTypes.create", false, false, false],
          ["roomTypes.delete", false, false, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            19 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }
      });

      test("changes permissions in the servers category", async ({ page }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        const category = page.getByTestId("permission-category").nth(8);
        await expect(category).toContainText(
          "admin.roles.permissions.servers.title",
        );
        await expect(category.getByTestId("permission-group")).toHaveCount(5);

        for (const [index, [permission, explicit, included, disabled]] of [
          ["servers.viewAny", false, false, false],
          ["servers.view", false, false, false],
          ["servers.update", false, false, false],
          ["servers.create", false, false, false],
          ["servers.delete", false, false, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            23 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }

        await page.locator("#servers\\.delete").click();
        await page.locator("#servers\\.create").click();
        await page.locator("#servers\\.update").click();
        await page.locator("#servers\\.view").click();
        await page.locator("#servers\\.view_any").click();

        for (const [index, [permission, explicit, included, disabled]] of [
          ["servers.viewAny", true, true, false],
          ["servers.view", true, true, false],
          ["servers.update", true, true, false],
          ["servers.create", true, true, false],
          ["servers.delete", true, true, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            23 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }
      });

      test("changes permissions in the server_pools category", async ({
        page,
      }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        const category = page.getByTestId("permission-category").nth(9);
        await expect(category).toContainText(
          "admin.roles.permissions.server_pools.title",
        );
        await expect(category.getByTestId("permission-group")).toHaveCount(5);

        for (const [index, [permission, explicit, included, disabled]] of [
          ["serverPools.viewAny", false, true, false],
          ["serverPools.view", false, false, false],
          ["serverPools.update", false, false, false],
          ["serverPools.create", false, false, false],
          ["serverPools.delete", false, false, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            28 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }

        await page.locator("#server_pools\\.delete").click();
        await page.locator("#server_pools\\.create").click();
        await page.locator("#server_pools\\.update").click();
        await page.locator("#server_pools\\.view").click();
        await page.locator("#server_pools\\.view_any").click();

        for (const [index, [permission, explicit, included, disabled]] of [
          ["serverPools.viewAny", true, true, false],
          ["serverPools.view", true, true, false],
          ["serverPools.update", true, true, false],
          ["serverPools.create", true, true, false],
          ["serverPools.delete", true, true, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            28 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }
      });

      test("changes permissions in the streaming category", async ({
        page,
        roleResponse,
      }) => {
        roleResponse.data.permissions = [];
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        const category = page.getByTestId("permission-category").nth(10);
        await expect(category).toContainText(
          "admin.roles.permissions.streaming.title",
        );
        await expect(category.getByTestId("permission-group")).toHaveCount(2);

        await test.step("initial permissions of category streaming", async () => {
          await checkPermissionGroup(
            page,
            4,
            "admin.view",
            false,
            false,
            false,
          );
          for (const [index, [permission, explicit, included, disabled]] of [
            ["streaming.viewAny", false, false, false],
            ["streaming.update", false, false, false],
          ].entries()) {
            await checkPermissionGroup(
              page,
              33 + index,
              permission,
              explicit,
              included,
              disabled,
            );
          }
        });

        await test.step("change permissions of category streaming", async () => {
          await page.locator("#streaming\\.update").click();
          await checkPermissionGroup(page, 4, "admin.view", false, true, false);

          for (const [index, [permission, explicit, included, disabled]] of [
            ["streaming.viewAny", false, true, false],
            ["streaming.update", true, true, false],
          ].entries()) {
            await checkPermissionGroup(
              page,
              33 + index,
              permission,
              explicit,
              included,
              disabled,
            );
          }
        });
      });
    });

    test.describe("without included permissions", () => {
      test.beforeEach(async ({ roleResponse, permissionsResponse }) => {
        for (const permission of permissionsResponse.data) {
          permission.included_permissions = [];
        }
        roleResponse.data.permissions = [];
      });

      test("changes permissions in the rooms category", async ({ page }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        await test.step("initial permissions of category rooms", async () => {
          for (const [index, [permission, explicit, included, disabled]] of [
            ["rooms.create", false, false, false],
            ["rooms.viewAll", false, false, false],
            ["rooms.manage", false, false, false],
          ].entries()) {
            await checkPermissionGroup(
              page,
              0 + index,
              permission,
              explicit,
              included,
              disabled,
            );
          }
        });

        await test.step("change permissions of category rooms", async () => {
          await page.locator("#rooms\\.manage").click();

          for (const [index, [permission, explicit, included, disabled]] of [
            ["rooms.create", false, false, false],
            ["rooms.viewAll", false, false, false],
            ["rooms.manage", true, true, false],
          ].entries()) {
            await checkPermissionGroup(
              page,
              0 + index,
              permission,
              explicit,
              included,
              disabled,
            );
          }
        });
      });

      test("shows initial permissions in the meetings category", async ({
        page,
      }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        for (const [index, [permission, explicit, included, disabled]] of [
          ["meetings.viewAny", false, false, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            3 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }
      });

      test("shows initial permissions in the admin category", async ({
        page,
      }) => {
        await page.goto("/admin/roles/2/edit");

        await expect(page.locator("#name")).toHaveValue("Staff");

        for (const [index, [permission, explicit, included, disabled]] of [
          ["admin.view", false, false, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            4 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }
      });

      test("changes permissions in the settings category", async ({ page }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        await test.step("initial permissions of category settings", async () => {
          for (const [index, [permission, explicit, included, disabled]] of [
            ["settings.viewAny", false, false, false],
            ["settings.update", false, false, false],
          ].entries()) {
            await checkPermissionGroup(
              page,
              5 + index,
              permission,
              explicit,
              included,
              disabled,
            );
          }
        });

        await test.step("change permissions of category settings", async () => {
          await page.locator("#settings\\.update").click();

          for (const [index, [permission, explicit, included, disabled]] of [
            ["settings.viewAny", false, false, false],
            ["settings.update", true, true, false],
          ].entries()) {
            await checkPermissionGroup(
              page,
              5 + index,
              permission,
              explicit,
              included,
              disabled,
            );
          }
        });
      });

      test("shows initial permissions in the system category", async ({
        page,
      }) => {
        await page.goto("/admin/roles/2/edit");

        await expect(page.locator("#name")).toHaveValue("Staff");

        for (const [index, [permission, explicit, included, disabled]] of [
          ["system.monitor", false, false, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            7 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }
      });

      test("changes permissions in the users category", async ({ page }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        await test.step("initial permissions of category users", async () => {
          for (const [index, [permission, explicit, included, disabled]] of [
            ["users.viewAny", false, false, false],
            ["users.view", false, false, false],
            ["users.update", false, false, false],
            ["users.create", false, false, false],
            ["users.delete", false, false, false],
            ["users.updateOwnAttributes", false, false, false],
          ].entries()) {
            await checkPermissionGroup(
              page,
              8 + index,
              permission,
              explicit,
              included,
              disabled,
            );
          }
        });

        await test.step("change permissions of category users", async () => {
          await page.locator("#users\\.delete").click();

          for (const [index, [permission, explicit, included, disabled]] of [
            ["users.viewAny", false, false, false],
            ["users.view", false, false, false],
            ["users.update", false, false, false],
            ["users.create", false, false, false],
            ["users.delete", true, true, false],
            ["users.updateOwnAttributes", false, false, false],
          ].entries()) {
            await checkPermissionGroup(
              page,
              8 + index,
              permission,
              explicit,
              included,
              disabled,
            );
          }
        });
      });

      test("changes permissions in the roles category", async ({ page }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        await test.step("initial permissions of category roles", async () => {
          for (const [index, [permission, explicit, included, disabled]] of [
            ["roles.viewAny", false, false, false],
            ["roles.view", false, false, false],
            ["roles.update", false, false, false],
            ["roles.create", false, false, false],
            ["roles.delete", false, false, false],
          ].entries()) {
            await checkPermissionGroup(
              page,
              14 + index,
              permission,
              explicit,
              included,
              disabled,
            );
          }
        });

        await test.step("change permissions of category roles", async () => {
          await page.locator("#roles\\.delete").click();

          for (const [index, [permission, explicit, included, disabled]] of [
            ["roles.viewAny", false, false, false],
            ["roles.view", false, false, false],
            ["roles.update", false, false, false],
            ["roles.create", false, false, false],
            ["roles.delete", true, true, false],
          ].entries()) {
            await checkPermissionGroup(
              page,
              14 + index,
              permission,
              explicit,
              included,
              disabled,
            );
          }
        });
      });

      test("changes permissions in the room_types category", async ({
        page,
      }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        await test.step("initial permissions of category room_types", async () => {
          for (const [index, [permission, explicit, included, disabled]] of [
            ["roomTypes.view", false, false, false],
            ["roomTypes.update", false, false, false],
            ["roomTypes.create", false, false, false],
            ["roomTypes.delete", false, false, false],
          ].entries()) {
            await checkPermissionGroup(
              page,
              19 + index,
              permission,
              explicit,
              included,
              disabled,
            );
          }
        });

        await test.step("change permissions of category room_types", async () => {
          await page.locator("#room_types\\.delete").click();

          for (const [index, [permission, explicit, included, disabled]] of [
            ["roomTypes.view", false, false, false],
            ["roomTypes.update", false, false, false],
            ["roomTypes.create", false, false, false],
            ["roomTypes.delete", true, true, false],
          ].entries()) {
            await checkPermissionGroup(
              page,
              19 + index,
              permission,
              explicit,
              included,
              disabled,
            );
          }
        });
      });

      test("changes permissions in the servers category", async ({ page }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        await test.step("initial permissions of category servers", async () => {
          for (const [index, [permission, explicit, included, disabled]] of [
            ["servers.viewAny", false, false, false],
            ["servers.view", false, false, false],
            ["servers.update", false, false, false],
            ["servers.create", false, false, false],
            ["servers.delete", false, false, false],
          ].entries()) {
            await checkPermissionGroup(
              page,
              23 + index,
              permission,
              explicit,
              included,
              disabled,
            );
          }
        });

        await test.step("change permissions of category servers", async () => {
          await page.locator("#servers\\.delete").click();

          for (const [index, [permission, explicit, included, disabled]] of [
            ["servers.viewAny", false, false, false],
            ["servers.view", false, false, false],
            ["servers.update", false, false, false],
            ["servers.create", false, false, false],
            ["servers.delete", true, true, false],
          ].entries()) {
            await checkPermissionGroup(
              page,
              23 + index,
              permission,
              explicit,
              included,
              disabled,
            );
          }
        });
      });

      test("changes permissions in the server_pools category", async ({
        page,
      }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        await test.step("initial permissions of category server_pools", async () => {
          for (const [index, [permission, explicit, included, disabled]] of [
            ["serverPools.viewAny", false, false, false],
            ["serverPools.view", false, false, false],
            ["serverPools.update", false, false, false],
            ["serverPools.create", false, false, false],
            ["serverPools.delete", false, false, false],
          ].entries()) {
            await checkPermissionGroup(
              page,
              28 + index,
              permission,
              explicit,
              included,
              disabled,
            );
          }
        });

        await test.step("change permissions of category server_pools", async () => {
          await page.locator("#server_pools\\.delete").click();

          for (const [index, [permission, explicit, included, disabled]] of [
            ["serverPools.viewAny", false, false, false],
            ["serverPools.view", false, false, false],
            ["serverPools.update", false, false, false],
            ["serverPools.create", false, false, false],
            ["serverPools.delete", true, true, false],
          ].entries()) {
            await checkPermissionGroup(
              page,
              28 + index,
              permission,
              explicit,
              included,
              disabled,
            );
          }
        });
      });

      test("changes permissions in the streaming category", async ({
        page,
      }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        await test.step("initial permissions of category streaming", async () => {
          for (const [index, [permission, explicit, included, disabled]] of [
            ["streaming.viewAny", false, false, false],
            ["streaming.update", false, false, false],
          ].entries()) {
            await checkPermissionGroup(
              page,
              33 + index,
              permission,
              explicit,
              included,
              disabled,
            );
          }
        });

        await test.step("change permissions of category streaming", async () => {
          await page.locator("#streaming\\.update").click();

          await checkPermissionGroup(
            page,
            4,
            "admin.view",
            false,
            false,
            false,
          );

          for (const [index, [permission, explicit, included, disabled]] of [
            ["streaming.viewAny", false, false, false],
            ["streaming.update", true, true, false],
          ].entries()) {
            await checkPermissionGroup(
              page,
              33 + index,
              permission,
              explicit,
              included,
              disabled,
            );
          }
        });
      });
    });

    test.describe("with restricted permissions", () => {
      test.beforeEach(async ({ roleResponse }) => {
        roleResponse.data.permissions = [];
      });

      test("restrictions for servers, server pools and system", async ({
        page,
        permissionsResponse,
      }) => {
        permissionsResponse.meta.restrictions = [
          "servers.*",
          "system.monitor",
          "serverPools.viewAny",
          "serverPools.view",
          "serverPools.create",
          "serverPools.update",
          "serverPools.delete",
        ];

        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        const list = page.getByTestId("permission-list");
        await expect(list).toContainText("admin.roles.permission_name");
        await expect(list).toContainText("admin.roles.permission_explicit");
        await expect(list).toContainText("admin.roles.permission_included");
        await expect(list.getByTestId("permission-category")).toHaveCount(11);

        for (const [index, [permission, explicit, included, disabled]] of [
          ["rooms.create", false, false, false],
          ["rooms.viewAll", false, false, false],
          ["rooms.manage", false, false, false],
          ["meetings.viewAny", false, false, false],
          ["admin.view", false, false, false],
          ["settings.viewAny", false, false, false],
          ["settings.update", false, false, false],
          ["system.monitor", false, false, true],
          ["users.viewAny", false, false, false],
          ["users.view", false, false, false],
          ["users.update", false, false, false],
          ["users.create", false, false, false],
          ["users.delete", false, false, false],
          ["users.updateOwnAttributes", false, false, false],
          ["roles.viewAny", false, false, false],
          ["roles.view", false, false, false],
          ["roles.update", false, false, false],
          ["roles.create", false, false, false],
          ["roles.delete", false, false, false],
          ["roomTypes.view", false, false, false],
          ["roomTypes.update", false, false, false],
          ["roomTypes.create", false, false, false],
          ["roomTypes.delete", false, false, false],
          ["servers.viewAny", false, false, true],
          ["servers.view", false, false, true],
          ["servers.update", false, false, true],
          ["servers.create", false, false, true],
          ["servers.delete", false, false, true],
          ["serverPools.viewAny", false, false, true],
          ["serverPools.view", false, false, true],
          ["serverPools.update", false, false, true],
          ["serverPools.create", false, false, true],
          ["serverPools.delete", false, false, true],
        ].entries()) {
          await checkPermissionGroup(
            page,
            0 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }
      });

      test("selects a permission that includes a restricted permission", async ({
        page,
        permissionsResponse,
      }) => {
        permissionsResponse.meta.restrictions = [
          "servers.*",
          "system.monitor",
          "serverPools.viewAny",
          "serverPools.view",
          "serverPools.create",
          "serverPools.update",
          "serverPools.delete",
        ];

        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        await page.locator("#room_types\\.delete").click();

        // The restricted permission is included by the selected one, but can not be changed
        for (const [index, [permission, explicit, included, disabled]] of [
          ["serverPools.viewAny", false, true, true],
          ["serverPools.view", false, false, true],
          ["serverPools.update", false, false, true],
          ["serverPools.create", false, false, true],
          ["serverPools.delete", false, false, true],
        ].entries()) {
          await checkPermissionGroup(
            page,
            28 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }
      });

      test("restrictions for the other categories", async ({
        page,
        permissionsResponse,
      }) => {
        permissionsResponse.meta.restrictions = [
          "rooms.*",
          "meetings.viewAny",
          "admin.view",
          "settings.*",
          "users.*",
          "roles.*",
          "roomTypes.*",
        ];

        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        const list = page.getByTestId("permission-list");
        await expect(list).toContainText("admin.roles.permission_name");
        await expect(list).toContainText("admin.roles.permission_explicit");
        await expect(list).toContainText("admin.roles.permission_included");
        await expect(list.getByTestId("permission-category")).toHaveCount(11);

        for (const [index, [permission, explicit, included, disabled]] of [
          ["rooms.create", false, false, true],
          ["rooms.viewAll", false, false, true],
          ["rooms.manage", false, false, true],
          ["meetings.viewAny", false, false, true],
          ["admin.view", false, false, true],
          ["settings.viewAny", false, false, true],
          ["settings.update", false, false, true],
          ["system.monitor", false, false, false],
          ["users.viewAny", false, false, true],
          ["users.view", false, false, true],
          ["users.update", false, false, true],
          ["users.create", false, false, true],
          ["users.delete", false, false, true],
          ["users.updateOwnAttributes", false, false, true],
          ["roles.viewAny", false, false, true],
          ["roles.view", false, false, true],
          ["roles.update", false, false, true],
          ["roles.create", false, false, true],
          ["roles.delete", false, false, true],
          ["roomTypes.view", false, false, true],
          ["roomTypes.update", false, false, true],
          ["roomTypes.create", false, false, true],
          ["roomTypes.delete", false, false, true],
          ["servers.viewAny", false, false, false],
          ["servers.view", false, false, false],
          ["servers.update", false, false, false],
          ["servers.create", false, false, false],
          ["servers.delete", false, false, false],
          ["serverPools.viewAny", false, false, false],
          ["serverPools.view", false, false, false],
          ["serverPools.update", false, false, false],
          ["serverPools.create", false, false, false],
          ["serverPools.delete", false, false, false],
        ].entries()) {
          await checkPermissionGroup(
            page,
            0 + index,
            permission,
            explicit,
            included,
            disabled,
          );
        }
      });
    });
  });

  test.describe("save", () => {
    test("saves the updated name, room limit and permissions", async ({
      page,
      getRoleApiMock,
      roleResponse,
    }) => {
      await page.goto("/admin/roles/2/edit");
      await expect(page.locator("#name")).toHaveValue("Staff");

      await test.step("changes the name, room limit and permissions", async () => {
        const nameField = page.getByTestId("name-field");
        await expect(nameField).toBeVisible();
        await expect(nameField).toContainText("app.model_name");

        await page.locator("#name").fill("Standard role");

        await expectAdminBreadcrumbs(
          page,
          "admin.breadcrumbs.roles.index",
          'admin.breadcrumbs.roles.edit_{"name":"Staff"}',
        );

        await page.locator("#unlimited").click();

        await page.locator("#system\\.monitor").check();
        await page.locator("#rooms\\.create").uncheck();
      });

      const role = structuredClone(roleResponse);
      role.data.name = "Standard role";
      role.data.room_limit = -1;
      role.data.permissions = role.data.permissions.filter(
        (permission) => permission.id !== 3,
      );
      role.data.permissions.push({ id: 35, name: "system.monitor" });
      const selectedPermissions = [4, 6, 15, 22, 23, 24, 35];
      getRoleApiMock.respondWith({ json: role });
      const putRoleApiMock = await mockApiRequest(page, "PUT", "roles/2", {
        json: role,
        hold: true,
      });

      await expect(page.locator("#rooms\\.create")).toBeVisible();
      await expect(page.getByTestId("overlay")).toHaveCount(0);
      await expect(page.getByTestId("roles-save-button")).toHaveText(
        "app.save",
      );

      await test.step("sends the changed data", async () => {
        await page.getByTestId("roles-save-button").click();

        await expect(putRoleApiMock).toHaveReceivedRequest({
          json: {
            name: "Standard role",
            room_limit: -1,
            permissions: selectedPermissions,
            updated_at: role.data.updated_at,
          },
        });
      });

      await test.step("disables the form while saving", async () => {
        await expect(page.getByTestId("overlay")).toBeVisible();
        await expect(page.locator("#name")).toBeDisabled();
        await expect(page.locator("#default")).toBeDisabled();
        await expect(page.locator("#unlimited")).toBeDisabled();
        await expect(page.locator("#custom")).toBeDisabled();
        await expect(page.locator("#room-limit")).toHaveCount(0);
        await expect(
          page.getByTestId("roles-room-limit-help-button"),
        ).toBeDisabled();
        await expect(page.getByTestId("permission-group")).toHaveCount(0);

        const cancelButton = page.getByTestId("roles-cancel-edit-button");
        await expect(cancelButton).toBeVisible();
        await expect(cancelButton).toHaveJSProperty("tagName", "BUTTON");
        await expect(cancelButton).toBeDisabled();
        await expect(page.getByTestId("roles-delete-button")).toBeDisabled();
        await expect(page.getByTestId("roles-save-button")).toBeDisabled();
      });

      await putRoleApiMock.release();

      await test.step("shows the saved role", async () => {
        await expect(page).toHaveURL(/\/admin\/roles\/2$/);
        await expectAdminBreadcrumbs(
          page,
          "admin.breadcrumbs.roles.index",
          'admin.breadcrumbs.roles.view_{"name":"Standard role"}',
        );
        await expect(page.getByTestId("overlay")).toHaveCount(0);
        await expect(page.locator("#name")).toHaveValue("Standard role");
        await expect(page.locator("#unlimited")).toBeChecked();
        await expect(page.locator("#system\\.monitor")).toBeChecked();
        await expect(page.locator("#rooms\\.create")).not.toBeChecked();
      });
    });

    test("saves a custom room limit", async ({ page, roleResponse }) => {
      await page.goto("/admin/roles/2/edit");
      await expect(page.locator("#name")).toHaveValue("Staff");

      await page.locator("#custom").click();
      await expect(page.locator("#room-limit")).toHaveValue("0");
      await page.locator("#room-limit").fill("5");

      roleResponse.data.room_limit = 5;
      const putRoleApiMock = await mockApiRequest(page, "PUT", "roles/2", {
        json: roleResponse,
        hold: true,
      });

      await test.step("sends the custom room limit", async () => {
        await page.getByTestId("roles-save-button").click();

        await expect(putRoleApiMock).toHaveReceivedRequest({
          json: {
            name: "Staff",
            room_limit: 5,
            permissions: roleResponse.data.permissions.map(
              (permission) => permission.id,
            ),
            updated_at: roleResponse.data.updated_at,
          },
        });
      });

      await test.step("disables the form while saving", async () => {
        await expect(page.getByTestId("overlay")).toBeVisible();
        await expect(page.locator("#name")).toBeDisabled();
        await expect(page.locator("#default")).toBeDisabled();
        await expect(page.locator("#unlimited")).toBeDisabled();
        await expect(page.locator("#custom")).toBeDisabled();
        await expect(page.locator("#room-limit")).toBeDisabled();
      });

      await putRoleApiMock.release();

      await test.step("shows the saved room limit", async () => {
        await expect(page).toHaveURL(/\/admin\/roles\/2$/);
        await expectAdminBreadcrumbs(
          page,
          "admin.breadcrumbs.roles.index",
          'admin.breadcrumbs.roles.view_{"name":"Staff"}',
        );
        await expect(page.getByTestId("overlay")).toHaveCount(0);
        await expect(page.locator("#room-limit")).toHaveValue("5");
      });
    });

    test("preserves the unlimited room limit when saving", async ({
      page,
      roleResponse,
    }) => {
      roleResponse.data.room_limit = -1;
      const putRoleApiMock = await mockApiRequest(page, "PUT", "roles/2", {
        json: roleResponse,
      });

      await page.goto("/admin/roles/2/edit");
      await expect(page.locator("#unlimited")).toBeChecked();

      await page.getByTestId("roles-save-button").click();

      await expect(putRoleApiMock).toHaveReceivedRequest({
        json: {
          name: "Staff",
          room_limit: -1,
          permissions: roleResponse.data.permissions.map(
            (permission) => permission.id,
          ),
          updated_at: roleResponse.data.updated_at,
        },
      });

      await expect(page).toHaveURL(/\/admin\/roles\/2$/);
      await expectAdminBreadcrumbs(
        page,
        "admin.breadcrumbs.roles.index",
        'admin.breadcrumbs.roles.view_{"name":"Staff"}',
      );
    });

    test("saves the default room limit after switching from a custom limit", async ({
      page,
      roleResponse,
    }) => {
      roleResponse.data.room_limit = 5;

      await page.goto("/admin/roles/2/edit");
      await expect(page.locator("#room-limit")).toHaveValue("5");
      await page.locator("#default").click();
      await expect(page.locator("#room-limit")).toHaveCount(0);

      roleResponse.data.room_limit = null;
      const putRoleApiMock = await mockApiRequest(page, "PUT", "roles/2", {
        json: roleResponse,
      });

      await page.getByTestId("roles-save-button").click();

      await expect(putRoleApiMock).toHaveReceivedRequest({
        json: {
          name: "Staff",
          room_limit: null,
          permissions: roleResponse.data.permissions.map(
            (permission) => permission.id,
          ),
          updated_at: roleResponse.data.updated_at,
        },
      });

      await expect(page).toHaveURL(/\/admin\/roles\/2$/);
      await expectAdminBreadcrumbs(
        page,
        "admin.breadcrumbs.roles.index",
        'admin.breadcrumbs.roles.view_{"name":"Staff"}',
      );
    });
  });

  test.describe("save errors", () => {
    test("422 error shows validation messages", async ({ page }) => {
      await page.goto("/admin/roles/2/edit");
      await expect(page.locator("#name")).toHaveValue("Staff");

      await mockApiRequest(
        page,
        "PUT",
        "roles/2",
        validationErrors(
          {
            name: ["The Name field is required."],
            room_limit: ["The Room limit must be at least -1."],
            permissions: ["The Permissions field must be present."],
          },
          "The name field is required. (and 2 more errors)",
        ),
      );

      await page.getByTestId("roles-save-button").click();

      await expectToastAndClose(
        page,
        "The name field is required. (and 2 more errors)",
      );

      await expect(page.getByTestId("name-field")).toContainText(
        "The Name field is required.",
      );
      await expect(page.getByTestId("room-limit-field")).toContainText(
        "The Room limit must be at least -1.",
      );
      await expect(
        page.getByText("The Permissions field must be present."),
      ).toBeVisible();
    });

    test("500 error clears validation feedback from the earlier 422 response", async ({
      page,
    }) => {
      await page.goto("/admin/roles/2/edit");
      await expect(page.locator("#name")).toHaveValue("Staff");

      await mockApiRequest(
        page,
        "PUT",
        "roles/2",
        validationErrors(
          {
            name: ["The Name field is required."],
            room_limit: ["The Room limit must be at least -1."],
            permissions: ["The Permissions field must be present."],
          },
          "The name field is required. (and 2 more errors)",
        ),
      );

      await page.getByTestId("roles-save-button").click();
      await expectToastAndClose(
        page,
        "The name field is required. (and 2 more errors)",
      );
      await expect(page.getByTestId("name-field")).toContainText(
        "The Name field is required.",
      );

      await mockApiRequest(page, "PUT", "roles/2", serverError());

      await page.getByTestId("roles-save-button").click();

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);

      // Check that 422 error messages are hidden
      await expect(page.getByTestId("name-field")).toBeVisible();
      await expect(page.getByTestId("name-field")).not.toContainText(
        "The Name field is required.",
      );
      await expect(page.getByTestId("room-limit-field")).toBeVisible();
      await expect(page.getByTestId("room-limit-field")).not.toContainText(
        "The Room limit must be at least -1.",
      );
      await expect(
        page.getByText("The Permissions field must be present."),
      ).toHaveCount(0);
    });

    test("500 error shows a server error toast", async ({ page }) => {
      await page.goto("/admin/roles/2/edit");
      await expect(page.locator("#name")).toHaveValue("Staff");

      await mockApiRequest(page, "PUT", "roles/2", serverError());

      await page.getByTestId("roles-save-button").click();

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);
    });

    test.describe("stale model", () => {
      test("428 error reloads the latest role data after a stale edit", async ({
        page,
      }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        const dialog = page.getByTestId("stale-role-dialog");
        await expect(dialog).toHaveCount(0);

        const role = readTestData("role.json");
        role.data.name = "Standard role";
        role.data.room_limit = -1;
        await mockApiRequest(page, "PUT", "roles/2", {
          status: 428,
          json: { new_model: role.data, message: "stale_model" },
        });

        await test.step("shows the stale role dialog", async () => {
          await page.getByTestId("roles-save-button").click();
          await expect(dialog).toBeVisible();
          await expect(dialog).toContainText("app.errors.stale_error");
          await expect(dialog).toContainText(
            'app.errors.stale_model_{"model":"app.model.role"}',
          );
          await expect(
            dialog.getByTestId("stale-dialog-reject-button"),
          ).toBeVisible();
          await expect(
            dialog.getByTestId("stale-dialog-reject-button"),
          ).toHaveText("app.reload");
          await expect(
            dialog.getByTestId("stale-dialog-accept-button"),
          ).toBeVisible();
          await expect(
            dialog.getByTestId("stale-dialog-accept-button"),
          ).toHaveText("app.overwrite");
        });

        await test.step("reloads the role with the new data", async () => {
          await dialog.getByTestId("stale-dialog-reject-button").click();

          await expect(dialog).toHaveCount(0);
          await expectAdminBreadcrumbs(
            page,
            "admin.breadcrumbs.roles.index",
            'admin.breadcrumbs.roles.edit_{"name":"Standard role"}',
          );
          await expect(page.locator("#name")).toHaveValue("Standard role");
          await expect(page.locator("#unlimited")).toBeChecked();
          await expect(page.locator("#room-limit")).toHaveCount(0);
          await checkPermissionGroup(
            page,
            0,
            "rooms.create",
            true,
            true,
            false,
          );
          await checkPermissionGroup(
            page,
            1,
            "rooms.viewAll",
            true,
            true,
            false,
          );
          await checkPermissionGroup(
            page,
            2,
            "rooms.manage",
            false,
            false,
            false,
          );
        });
      });

      test("428 error allows the user to overwrite stale role data", async ({
        page,
        getRoleApiMock,
      }) => {
        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        const dialog = page.getByTestId("stale-role-dialog");
        await expect(dialog).toHaveCount(0);

        // First stale error, reload to get the new data
        const reloadedRole = readTestData("role.json");
        reloadedRole.data.name = "Standard role";
        reloadedRole.data.room_limit = -1;
        const putRoleApiMock = await mockApiRequest(page, "PUT", "roles/2", {
          status: 428,
          json: { new_model: reloadedRole.data, message: "stale_model" },
        });

        await test.step("reloads the first stale role", async () => {
          await page.getByTestId("roles-save-button").click();
          await expect(dialog).toBeVisible();
          await dialog.getByTestId("stale-dialog-reject-button").click();
          await expect(page.locator("#name")).toHaveValue("Standard role");
        });

        await test.step("shows the second stale role dialog", async () => {
          const newerRole = readTestData("superuserRole.json");
          newerRole.data.name = "Standard role 2";
          newerRole.data.room_limit = -1;
          newerRole.data.superuser = false;
          putRoleApiMock.respondWith({
            status: 428,
            json: { new_model: newerRole.data, message: "stale_model" },
          });

          await expect(dialog).toHaveCount(0);
          await page.getByTestId("roles-save-button").click();
          await expect(dialog).toBeVisible();
          await expect(dialog).toContainText("app.errors.stale_error");
          await expect(dialog).toContainText(
            'app.errors.stale_model_{"model":"app.model.role"}',
          );
          await expect(
            dialog.getByTestId("stale-dialog-reject-button"),
          ).toHaveText("app.reload");
          await expect(
            dialog.getByTestId("stale-dialog-accept-button"),
          ).toHaveText("app.overwrite");
        });

        await test.step("overwrites with the current role data", async () => {
          getRoleApiMock.respondWith({
            json: reloadedRole,
          });
          const overwriteRequest = putRoleApiMock.respondWith({
            json: reloadedRole,
          });

          await dialog.getByTestId("stale-dialog-accept-button").click();
          await expect(overwriteRequest).toHaveReceivedRequest({
            json: {
              name: "Standard role",
              room_limit: -1,
              permissions: reloadedRole.data.permissions.map(
                (permission) => permission.id,
              ),
              updated_at: reloadedRole.data.updated_at,
            },
          });

          await expect(page).toHaveURL(/\/admin\/roles\/2$/);
          await expectAdminBreadcrumbs(
            page,
            "admin.breadcrumbs.roles.index",
            'admin.breadcrumbs.roles.view_{"name":"Standard role"}',
          );
        });
      });
    });

    test("404 error redirects to the roles index", async ({ page }) => {
      await page.goto("/admin/roles/2/edit");
      await expect(page.locator("#name")).toHaveValue("Staff");

      await mockApiRequest(page, "PUT", "roles/2", modelNotFound("role", [2]));

      await page.getByTestId("roles-save-button").click();

      // Check that redirect to the roles index worked and the error is shown
      await expect(page).toHaveURL((url) => url.pathname === "/admin/roles");
      await expectToastAndClose(page, [
        'app.flash.model_not_found.title_{"model":"app.model.role"}',
        'app.flash.model_not_found.details_{"ids":"2"}',
      ]);
    });

    test("401 error redirects role edits to login", async ({ page }) => {
      await page.goto("/admin/roles/2/edit");
      await expect(page.locator("#name")).toHaveValue("Staff");

      await mockApiRequest(page, "PUT", "roles/2", { status: 401 });

      await page.getByTestId("roles-save-button").click();

      await expectLoginRedirect(page, "/admin/roles/2/edit");
    });
  });

  test("shows initial permissions loading state", async ({
    page,
    permissionsResponse,
    getPermissionsApiMock,
  }) => {
    getPermissionsApiMock.respondWith({
      json: permissionsResponse,
      hold: true,
    });

    await page.goto("/admin/roles/2/edit");

    // Check loading
    await expect(page.getByTestId("roles-save-button")).toBeVisible();
    await expect(page.getByTestId("roles-save-button")).toBeDisabled();
    await expect(page.getByTestId("overlay")).toBeVisible();
    await expect(page.getByTestId("roles-cancel-edit-button")).toHaveCount(0);
    await expect(page.getByTestId("roles-edit-button")).toHaveCount(0);
    await expect(page.getByTestId("roles-delete-button")).toHaveCount(0);

    await getPermissionsApiMock.release();
    await expect(page.getByTestId("overlay")).toBeHidden();
    await expect(page.getByTestId("roles-save-button")).toBeEnabled();
  });

  test.describe("loading errors", () => {
    test("500 error shows a retry option for role permissions", async ({
      page,
      roleResponse,
      permissionsResponse,
      getPermissionsApiMock,
      getRoleApiMock,
    }) => {
      getPermissionsApiMock.respondWith(serverError());

      await page.goto("/admin/roles/2/edit");

      // Check that error message is shown
      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);

      // Check that overlay is still shown because of error
      await expect(page.getByTestId("loading-retry-button")).toBeVisible();
      await expect(page.getByTestId("overlay")).toBeVisible();
      await expect(page.getByTestId("roles-cancel-edit-button")).toHaveCount(0);
      await expect(page.getByTestId("roles-edit-button")).toHaveCount(0);
      await expect(page.getByTestId("roles-delete-button")).toHaveCount(0);
      await expect(page.getByTestId("roles-save-button")).toBeVisible();
      await expect(page.getByTestId("roles-save-button")).toBeDisabled();
      await expect(
        page.getByTestId("roles-room-limit-help-button"),
      ).toBeDisabled();

      // Reload with correct data
      const getRoleRequestsAfterChange = getRoleApiMock.respondWith({
        json: roleResponse,
      });
      const getPermissionsRequestsAfterChange2 =
        getPermissionsApiMock.respondWith({
          json: permissionsResponse,
        });

      await expect(page.getByTestId("loading-retry-button")).toHaveText(
        "app.reload",
      );
      await page.getByTestId("loading-retry-button").click();
      await getRoleRequestsAfterChange.waitForRequest();
      await getPermissionsRequestsAfterChange2.waitForRequest();

      // Check that overlay is not shown anymore
      await expect(page.locator("#name")).toHaveValue("Staff");
      await expect(page.getByTestId("overlay")).toHaveCount(0);
      await expect(page.getByTestId("loading-retry-button")).toHaveCount(0);
    });

    test("401 error redirects to login for role permissions", async ({
      page,
      getPermissionsApiMock,
    }) => {
      getPermissionsApiMock.respondWith({ status: 401 });

      await page.goto("/admin/roles/2/edit");

      await expectLoginRedirect(page, "/admin/roles/2/edit");
    });

    test("500 error shows a retry option for role data", async ({
      page,
      roleResponse,
      permissionsResponse,
      getRoleApiMock,
      getPermissionsApiMock,
    }) => {
      getRoleApiMock.respondWith(serverError());

      await page.goto("/admin/roles/2/edit");

      // Check that overlay is shown
      await expect(page.getByTestId("loading-retry-button")).toBeVisible();
      await expect(page.getByTestId("overlay")).toBeVisible();

      // Check that error message is shown
      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);
      await expect(
        page.getByTestId("roles-room-limit-help-button"),
      ).toBeDisabled();

      // Reload with correct data
      const getRoleRequestsAfterChange = getRoleApiMock.respondWith({
        json: roleResponse,
      });
      const getPermissionsRequestsAfterChange =
        getPermissionsApiMock.respondWith({
          json: permissionsResponse,
        });

      await expect(page.getByTestId("loading-retry-button")).toHaveText(
        "app.reload",
      );
      await page.getByTestId("loading-retry-button").click();
      await getRoleRequestsAfterChange.waitForRequest();
      await getPermissionsRequestsAfterChange.waitForRequest();

      // Check that overlay is not shown anymore
      await expect(page.locator("#name")).toHaveValue("Staff");
      await expect(page.getByTestId("overlay")).toHaveCount(0);
      await expect(page.getByTestId("loading-retry-button")).toHaveCount(0);
    });

    test("404 error redirects to the roles index", async ({
      page,
      getRoleApiMock,
    }) => {
      getRoleApiMock.respondWith(modelNotFound("role", [2]));

      await page.goto("/admin/roles/2/edit");

      await expect(page).toHaveURL((url) => url.pathname === "/admin/roles");
      await expectToastAndClose(page, [
        'app.flash.model_not_found.title_{"model":"app.model.role"}',
        'app.flash.model_not_found.details_{"ids":"2"}',
      ]);
    });

    test("401 error redirects to login for role data", async ({
      page,
      getRoleApiMock,
    }) => {
      getRoleApiMock.respondWith({
        status: 401,
        json: {},
      });

      await page.goto("/admin/roles/2/edit");

      await expectLoginRedirect(page, "/admin/roles/2/edit");
    });
  });

  for (const userIsSuperuser of [true, false]) {
    test.describe(`user is ${userIsSuperuser ? "" : "not "}superuser`, () => {
      test.beforeEach(({ currentUserResponse }) => {
        currentUserResponse.data.superuser = userIsSuperuser;
      });

      test("role that is not a superuser role is editable", async ({
        page,
        roleResponse,
      }) => {
        roleResponse.data.room_limit = 5;

        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Staff");

        const cancelButton = page.getByTestId("roles-cancel-edit-button");
        await expect(cancelButton).toBeVisible();
        await expect(cancelButton).toBeEnabled();
        await expect(cancelButton).toContainText("app.cancel_editing");
        await expect(cancelButton).toHaveAttribute("href", "/admin/roles/2");
        await expect(page.getByTestId("roles-edit-button")).toHaveCount(0);
        await expect(page.getByTestId("roles-delete-button")).toBeVisible();
        await expect(page.getByTestId("roles-delete-button")).toBeEnabled();
        await expect(page.getByTestId("roles-save-button")).toBeVisible();
        await expect(page.getByTestId("roles-save-button")).toBeEnabled();
        await expect(page.getByTestId("roles-save-button")).toContainText(
          "app.save",
        );

        // Check name and room limit field not disabled
        await expect(page.locator("#name")).toBeEnabled();
        await expect(page.locator("#default")).toBeEnabled();
        await expect(page.locator("#unlimited")).toBeEnabled();
        await expect(page.locator("#custom")).toBeEnabled();
        await expect(page.locator("#room-limit")).toBeEnabled();

        // Check permission list not disabled
        const checkboxes = page
          .getByTestId("permission-group")
          .getByRole("checkbox");
        await expect(checkboxes).toHaveCount(35);
        for (const checkbox of await checkboxes.all()) {
          await expect(checkbox).toBeEnabled();
        }
      });

      test("superuser role is only partly editable", async ({
        page,
        getRoleApiMock,
      }) => {
        getRoleApiMock.respondWith({
          json: readTestData("superuserRole.json"),
        });

        await page.goto("/admin/roles/2/edit");
        await expect(page.locator("#name")).toHaveValue("Superuser");

        const cancelButton = page.getByTestId("roles-cancel-edit-button");
        await expect(cancelButton).toBeVisible();
        await expect(cancelButton).toBeEnabled();
        await expect(cancelButton).toContainText("app.cancel_editing");
        await expect(cancelButton).toHaveAttribute("href", "/admin/roles/2");
        await expect(page.getByTestId("roles-edit-button")).toHaveCount(0);
        await expect(page.getByTestId("roles-delete-button")).toHaveCount(0);
        await expect(page.getByTestId("roles-save-button")).toBeVisible();
        await expect(page.getByTestId("roles-save-button")).toBeEnabled();
        await expect(page.getByTestId("roles-save-button")).toContainText(
          "app.save",
        );

        // Check name field not disabled
        await expect(page.locator("#name")).toBeEnabled();

        // Check room limit field is disabled
        await expect(page.locator("#default")).toBeDisabled();
        await expect(page.locator("#unlimited")).toBeDisabled();
        await expect(page.locator("#custom")).toBeDisabled();
        await expect(page.locator("#room-limit")).toHaveCount(0);

        // Check permission list is shown correctly and disabled
        await expect(
          page.getByText("admin.roles.permissions_title"),
        ).toBeVisible();
        const checkboxes = page
          .getByTestId("permission-group")
          .getByRole("checkbox");
        await expect(checkboxes).toHaveCount(35);
        for (const checkbox of await checkboxes.all()) {
          await expect(checkbox).toBeChecked();
          await expect(checkbox).toBeDisabled();
        }
      });
    });
  }
});
