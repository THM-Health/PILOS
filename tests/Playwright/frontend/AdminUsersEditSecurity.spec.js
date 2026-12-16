import { mergeTests } from "@playwright/test";
import { test as userControllerTest } from "../support/fixtures/userController.js";
import { test as roleControllerTest } from "../support/fixtures/roleController.js";
import { test as timezonesTest } from "../support/fixtures/timezones.js";
import { test as sessionControllerTest } from "../support/fixtures/sessionController.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";

import { expectLoginRedirect } from "../support/authRedirects.js";
import { expectMultiselectOptions } from "../support/admin.js";
import {
  mockApiRequest,
  validationErrors,
  serverError,
  modelNotFound,
} from "../support/api.js";

const test = mergeTests(
  userControllerTest,
  roleControllerTest,
  timezonesTest,
  sessionControllerTest,
);

test.use({ authenticated: true });

test.describe("Admin users edit security", () => {
  test.beforeEach(async ({ currentUserResponse, configResponse }) => {
    currentUserResponse.data.permissions = [
      "admin.view",
      "users.viewAny",
      "users.view",
      "users.update",
      "users.create",
      "users.delete",
      "roles.viewAny",
    ];
    configResponse.data.auth.local = true;
  });

  test("sets the tab hash when opening the security tab", async ({ page }) => {
    await page.goto("/admin/users/2/edit");
    await page.getByTestId("security-tab-button").click();

    await expect(page).toHaveURL(/\/admin\/users\/2\/edit#tab=security/);
    await expect(
      page.getByText("admin.users.roles_and_permissions"),
    ).toBeVisible();
  });

  test("shows security settings for a local user", async ({ page }) => {
    await page.goto("/admin/users/2/edit#tab=security");

    const rolesField = page.getByTestId("roles-field");
    await expect(rolesField).toBeVisible();
    await expect(rolesField).toContainText("app.roles");

    const chips = rolesField
      .getByTestId("role-dropdown")
      .getByTestId("role-chip");
    await expect(chips).toHaveCount(2);
    await expect(chips.nth(0)).toContainText("Students");
    await expect(chips.nth(0).getByTestId("remove-role-button")).toHaveCount(0);
    await expect(chips.nth(1)).toContainText("Staff");
    await expect(chips.nth(1).getByTestId("remove-role-button")).toBeVisible();

    await expect(
      page.getByTestId("security-tab-current-password-field"),
    ).toHaveCount(0);

    const password = page.getByTestId("new-password-field");
    await expect(password).toBeVisible();
    await expect(password).toContainText("auth.new_password");
    await expect(password.locator("#new_password")).toHaveValue("");

    const confirmation = page.getByTestId("new-password-confirmation-field");
    await expect(confirmation).toBeVisible();
    await expect(confirmation).toContainText("auth.new_password_confirmation");
    await expect(
      confirmation.locator("#new_password_confirmation"),
    ).toHaveValue("");

    await expect(page.getByTestId("session-panel")).toHaveCount(0);
  });

  test("shows security settings for an external user", async ({
    page,
    userResponse,
  }) => {
    userResponse.data.authenticator = "ldap";
    userResponse.data.external_id = "lwr";

    await page.goto("/admin/users/2/edit#tab=security");

    // Role select is shown and enabled (after roles are loaded)
    const rolesField = page.getByTestId("roles-field");
    await expect(rolesField).toBeVisible();
    await expect(rolesField).toContainText("app.roles");
    await expect(page.getByTestId("role-chip")).toHaveCount(2);
    await expect(page.getByTestId("users-roles-save-button")).toBeEnabled();
    await expect(rolesField.getByTestId("role-dropdown")).not.toHaveClass(
      /multiselect--disabled/,
    );

    // Password fields are hidden
    await expect(
      page.getByTestId("security-tab-current-password-field"),
    ).toHaveCount(0);
    await expect(page.getByTestId("new-password-field")).toHaveCount(0);
    await expect(
      page.getByTestId("new-password-confirmation-field"),
    ).toHaveCount(0);
    await expect(page.getByTestId("change-password-save-button")).toHaveCount(
      0,
    );

    await expect(page.getByTestId("session-panel")).toHaveCount(0);
  });

  test.describe("roles", () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/admin/users/2/edit#tab=security");
      await expect(page.getByTestId("role-chip")).toHaveCount(2);
    });

    test("role options", async ({ page }) => {
      await page.getByTestId("role-dropdown").click();

      const content = page.locator(".multiselect__content");
      await expect(content).toBeVisible();
      await expectMultiselectOptions(
        content,
        ["Superuser", "Staff", "Students"],
        "admin.roles.no_data",
      );

      const options = content.locator(".multiselect__option");
      await expect(options.nth(0)).toContainText("admin.roles.superuser");
      await expect(options.nth(0)).not.toContainText("admin.roles.automatic");
      await expect(options.nth(0)).not.toHaveClass(
        /multiselect__option--disabled/,
      );

      await expect(options.nth(1)).not.toContainText("admin.roles.superuser");
      await expect(options.nth(1)).not.toContainText("admin.roles.automatic");
      await expect(options.nth(1)).not.toHaveClass(
        /multiselect__option--disabled/,
      );
      await expect(options.nth(1)).toHaveClass(/multiselect__option--selected/);

      await expect(options.nth(2)).toContainText("admin.roles.automatic");
      await expect(options.nth(2)).not.toContainText("admin.roles.superuser");
      await expect(options.nth(2)).toHaveClass(/multiselect__option--disabled/);
    });

    test("superuser role is disabled for users that are not superusers", async ({
      page,
      currentUserResponse,
    }) => {
      currentUserResponse.data.superuser = false;
      currentUserResponse.data.permissions = [
        "admin.view",
        "users.viewAny",
        "users.view",
        "users.update",
        "users.create",
        "roles.viewAny",
      ];
      await page.reload();
      await expect(page.getByTestId("role-chip")).toHaveCount(2);

      await page.getByTestId("role-dropdown").click();

      const content = page.locator(".multiselect__content");
      await expect(content).toBeVisible();
      await expectMultiselectOptions(
        content,
        ["Superuser", "Staff", "Students"],
        "admin.roles.no_data",
      );

      const options = content.locator(".multiselect__option");
      await expect(options.nth(0)).toContainText("admin.roles.superuser");
      await expect(options.nth(0)).not.toContainText("admin.roles.automatic");
      await expect(options.nth(0)).toHaveClass(/multiselect__option--disabled/);

      await expect(options.nth(1)).not.toContainText("admin.roles.superuser");
      await expect(options.nth(1)).not.toContainText("admin.roles.automatic");
      await expect(options.nth(1)).not.toHaveClass(
        /multiselect__option--disabled/,
      );
      await expect(options.nth(1)).toHaveClass(/multiselect__option--selected/);

      await expect(options.nth(2)).toContainText("admin.roles.automatic");
      await expect(options.nth(2)).not.toContainText("admin.roles.superuser");
      await expect(options.nth(2)).toHaveClass(/multiselect__option--disabled/);
    });

    test("roles pagination and loading state", async ({
      page,
      rolesSecondPageResponse,
      getRolesApiMock,
    }) => {
      await page.getByTestId("role-dropdown").click();
      const content = page.locator(".multiselect__content");
      await expect(content).toBeVisible();

      const previous = content.getByTestId("previous-page-button");
      const next = content.getByTestId("next-page-button");
      await expect(previous).toContainText("app.previous_page");
      await expect(previous).toBeDisabled();
      await expect(next).toContainText("app.next_page");
      await expect(next).toBeEnabled();

      const getRolesRequestsAfterChange = getRolesApiMock.respondWith({
        json: rolesSecondPageResponse,
        hold: true,
      });
      await next.click();

      // Check loading
      await test.step("disables role pagination and selection while loading the next page", async () => {
        await expect(previous).toBeDisabled();
        await expect(next).toBeDisabled();
        await expect(page.getByTestId("role-dropdown")).toHaveClass(
          /multiselect--disabled/,
        );
        await expect(
          page.getByTestId("users-roles-save-button"),
        ).toBeDisabled();
      });

      await getRolesApiMock.release();
      await getRolesRequestsAfterChange.waitForRequest();

      await expect(page.getByTestId("users-roles-save-button")).toBeEnabled();
      await expect(page.getByTestId("role-dropdown")).not.toHaveClass(
        /multiselect--disabled/,
      );
      await expect(previous).toBeEnabled();
      await expect(next).toBeDisabled();
      await expectMultiselectOptions(
        content,
        ["Dean", "Faculty", "Manager"],
        "admin.roles.no_data",
      );

      const options = content.locator(".multiselect__option");
      for (let index = 0; index < 3; index++) {
        await expect(options.nth(index)).not.toContainText(
          "admin.roles.superuser",
        );
        await expect(options.nth(index)).not.toContainText(
          "admin.roles.automatic",
        );
        await expect(options.nth(index)).not.toHaveClass(
          /multiselect__option--disabled/,
        );
      }
    });

    test("selects and removes roles, then saves them while disabling controls", async ({
      page,
      userResponse,
      rolesSecondPageResponse,
      getRolesApiMock,
    }) => {
      await test.step("selects and removes roles", async () => {
        await page.getByTestId("role-dropdown").click();
        const content = page.locator(".multiselect__content");
        await expect(content).toBeVisible();
        await content.locator(".multiselect__option").nth(0).click();

        getRolesApiMock.respondWith({
          json: rolesSecondPageResponse,
        });
        await content.getByTestId("next-page-button").click();
        await expectMultiselectOptions(
          content,
          ["Dean", "Faculty", "Manager"],
          "admin.roles.no_data",
        );

        await content.locator(".multiselect__option").nth(0).click();
        await content.locator(".multiselect__option").nth(2).click();

        await expect(content).toBeVisible();
        const chips = page
          .getByTestId("role-dropdown")
          .getByTestId("role-chip");
        await expect(chips).toHaveCount(5);
        await expect(chips.nth(0)).toContainText("Students");
        await expect(
          chips.nth(0).getByTestId("remove-role-button"),
        ).toHaveCount(0);
        for (const [index, name] of [
          "Staff",
          "Superuser",
          "Dean",
          "Manager",
        ].entries()) {
          await expect(chips.nth(index + 1)).toContainText(name);
          await expect(
            chips.nth(index + 1).getByTestId("remove-role-button"),
          ).toBeVisible();
        }

        await chips.nth(1).getByTestId("remove-role-button").click();

        // Dropdown is closed
        await expect(content).toHaveCount(0);
        await expect(chips).toHaveCount(4);
        await expect(chips.nth(1)).toContainText("Superuser");
      });

      userResponse.data.roles = [
        { id: 1, name: "Superuser", automatic: false, superuser: true },
        { id: 3, name: "Students", automatic: true, superuser: false },
        { id: 4, name: "Dean", automatic: false, superuser: false },
        { id: 6, name: "Manager", automatic: false, superuser: false },
      ];
      const putUserApiMock = await mockApiRequest(page, "PUT", "users/2", {
        json: userResponse,
        hold: true,
      });

      await expect(page.getByTestId("users-roles-save-button")).toHaveText(
        "app.save",
      );
      await page.getByTestId("users-roles-save-button").click();

      await test.step("disables user edit controls while saving roles", async () => {
        await expect(page.getByTestId("base-tab-button")).toBeDisabled();
        await expect(page.getByTestId("email-tab-button")).toBeDisabled();
        await expect(page.getByTestId("security-tab-button")).toBeDisabled();
        await expect(page.getByTestId("others-tab-button")).toBeDisabled();

        await expect(
          page.getByTestId("users-cancel-edit-button"),
        ).toBeDisabled();
        await expect(
          page.getByTestId("users-reset-password-button"),
        ).toBeDisabled();
        await expect(page.getByTestId("users-delete-button")).toBeDisabled();

        await expect(page.locator("#new_password")).toBeDisabled();
        await expect(page.locator("#new_password_confirmation")).toBeDisabled();
        await expect(
          page.getByTestId("change-password-save-button"),
        ).toBeDisabled();
        await expect(page.getByTestId("role-dropdown")).toHaveClass(
          /multiselect--disabled/,
        );
        await expect(
          page.getByTestId("users-roles-save-button"),
        ).toBeDisabled();
      });

      await putUserApiMock.release();

      await test.step("sends the selected roles", async () => {
        expect(
          (await putUserApiMock.waitForRequest()).postDataJSON(),
        ).toMatchObject({
          roles: [3, 1, 4, 6],
        });
      });

      await test.step("opens the user security view", async () => {
        await expect(page).toHaveURL(/\/admin\/users\/2#tab=security/);
        await expect(page).not.toHaveURL(/\/edit/);
      });
    });
  });

  test.describe("save roles errors", () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/admin/users/2/edit#tab=security");
      await expect(page.getByTestId("role-chip")).toHaveCount(2);
    });

    test("422 error shows messages at the field", async ({ page }) => {
      const putUserApiMock = await mockApiRequest(
        page,
        "PUT",
        "users/2",
        validationErrors(
          { roles: ["The roles field is required."] },
          "The roles field is required.",
        ),
      );
      await page.getByTestId("users-roles-save-button").click();
      await putUserApiMock.waitForRequest();

      await expectToastAndClose(page, "The roles field is required.");
      await expect(page.getByTestId("roles-field")).toContainText(
        "The roles field is required.",
      );
    });

    test("500 error hides validation feedback from the earlier 422 response", async ({
      page,
    }) => {
      await mockApiRequest(
        page,
        "PUT",
        "users/2",
        validationErrors(
          { roles: ["The roles field is required."] },
          "The roles field is required.",
        ),
      );
      await page.getByTestId("users-roles-save-button").click();
      await expectToastAndClose(page, "The roles field is required.");
      await expect(page.getByTestId("roles-field")).toContainText(
        "The roles field is required.",
      );

      await mockApiRequest(page, "PUT", "users/2", serverError());
      await page.getByTestId("users-roles-save-button").click();

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);
      await expect(page.getByTestId("roles-field")).not.toContainText(
        "The roles field is required.",
      );
    });

    test("428 error shows stale dialog and reloads", async ({
      page,
      userResponse,
    }) => {
      userResponse.data.roles = [
        { id: 3, name: "Students", automatic: true },
        { id: 4, name: "Dean", automatic: false },
        { id: 6, name: "Manager", automatic: false },
      ];
      userResponse.data.user_locale = "de";
      userResponse.data.timezone = "Europe/Berlin";

      const putUserApiMock = await mockApiRequest(page, "PUT", "users/2", {
        status: 428,
        json: { message: "stale_model", new_model: userResponse.data },
      });

      await expect(page.getByTestId("stale-user-dialog")).toHaveCount(0);
      await page.getByTestId("users-roles-save-button").click();
      await putUserApiMock.waitForRequest();

      const dialog = page.getByTestId("stale-user-dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(
        'app.errors.stale_model_{"model":"app.model.user"}',
      );

      await page.getByTestId("stale-dialog-reload-button").click();

      await expect(page).toHaveURL(/\/admin\/users\/2/);
      await expect(page).not.toHaveURL(/\/edit/);
    });

    test("404 error redirects to the users index", async ({ page }) => {
      const putUserApiMock = await mockApiRequest(
        page,
        "PUT",
        "users/2",
        modelNotFound("user", [2]),
      );
      await page.getByTestId("users-roles-save-button").click();
      await putUserApiMock.waitForRequest();

      await expect(page).not.toHaveURL(/\/admin\/users\/2\/edit/);
      await expect(page).toHaveURL(/\/admin\/users/);
      await expectToastAndClose(page, [
        'app.flash.model_not_found.title_{"model":"app.model.user"}',
        'app.flash.model_not_found.details_{"ids":"2"}',
      ]);
    });

    test("401 error redirects to login", async ({ page }) => {
      const putUserApiMock = await mockApiRequest(page, "PUT", "users/2", {
        status: 401,
      });
      await page.getByTestId("users-roles-save-button").click();
      await putUserApiMock.waitForRequest();

      await expectLoginRedirect(page, "/admin/users/2/edit");
    });
  });

  test.describe("change password", () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/admin/users/2/edit#tab=security");
      await expect(page.getByTestId("role-chip")).toHaveCount(2);
    });

    test("changes the password", async ({ page, userResponse }) => {
      await page.locator("#new_password").fill("secretPassword123#");
      await page
        .locator("#new_password_confirmation")
        .fill("secretPassword123#");

      const putUserPasswordApiMock = await mockApiRequest(
        page,
        "PUT",
        "users/2/password",
        {
          json: userResponse,
          hold: true,
        },
      );

      await expect(page.getByTestId("change-password-save-button")).toHaveText(
        "auth.change_password",
      );
      await page.getByTestId("change-password-save-button").click();

      // Check loading
      await test.step("disables user edit controls while changing the password", async () => {
        await expect(page.getByTestId("base-tab-button")).toBeDisabled();
        await expect(page.getByTestId("email-tab-button")).toBeDisabled();
        await expect(page.getByTestId("security-tab-button")).toBeDisabled();
        await expect(page.getByTestId("others-tab-button")).toBeDisabled();

        await expect(
          page.getByTestId("users-cancel-edit-button"),
        ).toBeDisabled();
        await expect(
          page.getByTestId("users-reset-password-button"),
        ).toBeDisabled();
        await expect(page.getByTestId("users-delete-button")).toBeDisabled();

        await expect(page.locator("#new_password")).toBeDisabled();
        await expect(page.locator("#new_password_confirmation")).toBeDisabled();
        await expect(
          page.getByTestId("change-password-save-button"),
        ).toBeDisabled();
        await expect(page.getByTestId("role-dropdown")).toHaveClass(
          /multiselect--disabled/,
        );
        await expect(
          page.getByTestId("users-roles-save-button"),
        ).toBeDisabled();
      });

      await putUserPasswordApiMock.release();

      await expect(putUserPasswordApiMock).toHaveReceivedRequest({
        json: {
          new_password: "secretPassword123#",
          new_password_confirmation: "secretPassword123#",
        },
      });

      await expectToastAndClose(page, "auth.flash.password_changed");

      // Redirect to user view
      await expect(page).toHaveURL(/\/admin\/users\/2#tab=security/);
      await expect(page).not.toHaveURL(/\/edit/);
    });

    test.describe("errors", () => {
      test.beforeEach(async ({ page }) => {
        await page.getByTestId("new-password-field").locator("input").fill(" ");
        await page
          .getByTestId("new-password-confirmation-field")
          .locator("input")
          .fill(" ");
      });

      test("422 error shows messages at the fields", async ({ page }) => {
        const putUserPasswordApiMock = await mockApiRequest(
          page,
          "PUT",
          "users/2/password",
          validationErrors(
            {
              new_password: ["The New password field is required."],
              new_password_confirmation: [
                "The New password confirmation field is required.",
              ],
            },
            "The New password field is required. (and 1 more error)",
          ),
        );
        await page.getByTestId("change-password-save-button").click();
        await putUserPasswordApiMock.waitForRequest();

        await expectToastAndClose(
          page,
          "The New password field is required. (and 1 more error)",
        );
        await expect(page.getByTestId("new-password-field")).toContainText(
          "The New password field is required.",
        );
        await expect(
          page.getByTestId("new-password-confirmation-field"),
        ).toContainText("The New password confirmation field is required.");
      });

      test("500 error hides validation feedback from the earlier 422 response", async ({
        page,
      }) => {
        await mockApiRequest(
          page,
          "PUT",
          "users/2/password",
          validationErrors(
            {
              new_password: ["The New password field is required."],
              new_password_confirmation: [
                "The New password confirmation field is required.",
              ],
            },
            "The New password field is required. (and 1 more error)",
          ),
        );
        await page.getByTestId("change-password-save-button").click();
        await expectToastAndClose(
          page,
          "The New password field is required. (and 1 more error)",
        );
        await expect(page.getByTestId("new-password-field")).toContainText(
          "The New password field is required.",
        );

        // Fields are cleared after a failed request
        const password = page
          .getByTestId("new-password-field")
          .locator("input");
        const confirmation = page
          .getByTestId("new-password-confirmation-field")
          .locator("input");
        await expect(password).toHaveValue("");
        await password.fill("newSecretPassword123#");
        await expect(confirmation).toHaveValue("");
        await confirmation.fill("newSecretPassword123#");

        await mockApiRequest(page, "PUT", "users/2/password", serverError());
        await page.getByTestId("change-password-save-button").click();

        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);
        await expect(page.getByTestId("new-password-field")).not.toContainText(
          "The New password field is required.",
        );
        await expect(
          page.getByTestId("new-password-confirmation-field"),
        ).not.toContainText("The New password confirmation field is required.");
      });

      test("404 error redirects to the users index", async ({ page }) => {
        const putUserPasswordApiMock = await mockApiRequest(
          page,
          "PUT",
          "users/2/password",
          modelNotFound("user", [2]),
        );
        await page.getByTestId("change-password-save-button").click();
        await putUserPasswordApiMock.waitForRequest();

        await expect(page).not.toHaveURL(/\/admin\/users\/2\/edit/);
        await expect(page).toHaveURL(/\/admin\/users/);
        await expectToastAndClose(page, [
          'app.flash.model_not_found.title_{"model":"app.model.user"}',
          'app.flash.model_not_found.details_{"ids":"2"}',
        ]);
      });

      test("401 error redirects to login", async ({ page }) => {
        const putUserPasswordApiMock = await mockApiRequest(
          page,
          "PUT",
          "users/2/password",
          {
            status: 401,
          },
        );
        await page.getByTestId("change-password-save-button").click();
        await putUserPasswordApiMock.waitForRequest();

        await expectLoginRedirect(page, "/admin/users/2/edit");
      });
    });
  });

  test("disables role selection and saving while loading", async ({
    page,
    rolesResponse,
    getRolesApiMock,
  }) => {
    getRolesApiMock.respondWith({ json: rolesResponse, hold: true });
    await page.goto("/admin/users/2/edit#tab=security");
    await expect(page.getByTestId("users-roles-save-button")).toBeDisabled();
    await expect(page.getByTestId("role-dropdown")).toHaveClass(
      /multiselect--disabled/,
    );

    await getRolesApiMock.release();
    await expect(page.getByTestId("overlay")).toBeHidden();
    await expect(page.getByTestId("role-dropdown")).not.toHaveClass(
      /multiselect--disabled/,
    );
    await expect(page.getByTestId("users-roles-save-button")).toBeEnabled();
  });

  test.describe("load roles errors", () => {
    test("500 error and reload", async ({
      page,
      rolesResponse,
      getRolesApiMock,
    }) => {
      getRolesApiMock.respondWith(serverError());

      await page.goto("/admin/users/2/edit#tab=security");

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);

      await expect(page.getByTestId("role-dropdown")).toHaveClass(
        /multiselect--disabled/,
      );
      await expect(page.getByTestId("users-roles-save-button")).toBeDisabled();

      // Reload roles without errors
      const getRolesRequestsAfterChange2 = getRolesApiMock.respondWith({
        json: rolesResponse,
      });
      await page.getByTestId("roles-reload-button").click();
      await getRolesRequestsAfterChange2.waitForRequest();

      await expect(page.getByTestId("role-dropdown")).not.toHaveClass(
        /multiselect--disabled/,
      );
      await expect(page.getByTestId("users-roles-save-button")).toBeEnabled();
      await expect(page.getByTestId("roles-reload-button")).toHaveCount(0);

      await page.getByTestId("role-dropdown").click();
      await expect(page.locator(".multiselect__content")).toBeVisible();
      await expect(page.locator(".multiselect__option")).toHaveCount(5);
    });

    test("500 error when switching pages", async ({
      page,
      getRolesApiMock,
    }) => {
      await page.goto("/admin/users/2/edit#tab=security");
      await page.getByTestId("role-dropdown").click();
      await expect(page.locator(".multiselect__content")).toBeVisible();

      const getRolesRequestsAfterChange =
        getRolesApiMock.respondWith(serverError());
      await page.getByTestId("next-page-button").click();
      await getRolesRequestsAfterChange.waitForRequest();

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);

      await expect(page.getByTestId("role-dropdown")).toHaveClass(
        /multiselect--disabled/,
      );
      await expect(page.getByTestId("users-roles-save-button")).toBeDisabled();
    });

    test("401 error redirects to login", async ({ page, getRolesApiMock }) => {
      getRolesApiMock.respondWith({ status: 401 });

      await page.goto("/admin/users/2/edit#tab=security");

      await expectLoginRedirect(page, "/admin/users/2/edit");
    });

    test("401 error when switching pages redirects to login", async ({
      page,
      getRolesApiMock,
    }) => {
      await page.goto("/admin/users/2/edit#tab=security");
      await page.getByTestId("role-dropdown").click();
      await expect(page.locator(".multiselect__content")).toBeVisible();

      getRolesApiMock.respondWith({ status: 401 });
      await page.getByTestId("next-page-button").click();

      await expectLoginRedirect(page, "/admin/users/2/edit");
    });
  });
});
