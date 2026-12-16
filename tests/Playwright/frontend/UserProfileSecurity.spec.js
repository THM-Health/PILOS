import { mergeTests } from "@playwright/test";
import { test as userProfileTest } from "../support/fixtures/userProfile.js";
import { test as userControllerTest } from "../support/fixtures/userController.js";
import { test as timezonesTest } from "../support/fixtures/timezones.js";
import { test as sessionControllerTest } from "../support/fixtures/sessionController.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";
import { expectLoginRedirect } from "../support/authRedirects.js";
import {
  mockApiRequest,
  validationErrors,
  serverError,
} from "../support/api.js";

const test = mergeTests(
  userProfileTest,
  userControllerTest,
  timezonesTest,
  sessionControllerTest,
);

test.use({ authenticated: true });

test.describe("User profile security", () => {
  test("selecting the tab sets the hash", async ({ page }) => {
    await page.goto("/profile");
    await page.getByTestId("security-tab-button").click();

    await expect(page).toHaveURL(/\/profile#tab=security/);
    await expect(
      page.getByText("admin.users.roles_and_permissions"),
    ).toBeVisible();
  });

  test.describe("with password change allowed", () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/profile#tab=security");
      await expect(page.getByTestId("roles-field")).toBeVisible();
    });

    test("shows read-only roles", async ({ page }) => {
      await expect(
        page.getByText("admin.users.roles_and_permissions"),
      ).toBeVisible();
      const roles = page.getByTestId("roles-field");
      await expect(roles).toBeVisible();
      await expect(roles).toContainText("app.roles");
      const dropdown = roles.getByTestId("role-dropdown");
      await expect(dropdown).toContainText("Superuser");
      await expect(dropdown).toContainText("User");
      await expect(dropdown).toHaveClass(/multiselect--disabled/);
    });

    test("shows empty password fields", async ({ page }) => {
      const current = page.getByTestId("security-tab-current-password-field");
      await expect(current).toBeVisible();
      await expect(current).toContainText("auth.current_password");
      await expect(current.locator("#current_password")).toHaveValue("");

      const newPassword = page.getByTestId("new-password-field");
      await expect(newPassword).toBeVisible();
      await expect(newPassword).toContainText("auth.new_password");
      await expect(newPassword.locator("#new_password")).toHaveValue("");

      const confirmation = page.getByTestId("new-password-confirmation-field");
      await expect(confirmation).toBeVisible();
      await expect(confirmation).toContainText(
        "auth.new_password_confirmation",
      );
      await expect(
        confirmation.locator("#new_password_confirmation"),
      ).toHaveValue("");

      await expect(page.getByTestId("change-password-save-button")).toHaveText(
        "auth.change_password",
      );
    });

    test("shows the current and other sessions", async ({ page }) => {
      const sessions = page.getByTestId("session-panel");
      await expect(sessions).toHaveCount(2);

      await expect(sessions.nth(0)).toBeVisible();
      await expect(sessions.nth(0)).toContainText("Windows");
      await expect(sessions.nth(0)).toContainText("auth.sessions.current");
      await expect(sessions.nth(0)).toContainText(
        "auth.sessions.browser Chrome",
      );
      await expect(sessions.nth(0)).toContainText("auth.sessions.ip 10.9.1.2");

      await expect(sessions.nth(1)).toBeVisible();
      await expect(sessions.nth(1)).toContainText("iOS");
      await expect(sessions.nth(1)).toContainText("01/23/2022, 16:55");
      await expect(sessions.nth(1)).toContainText(
        "auth.sessions.browser Mobile Safari",
      );
      await expect(sessions.nth(1)).toContainText("auth.sessions.ip 10.9.1.5");

      await expect(page.getByTestId("logout-all-sessions-button")).toHaveText(
        "auth.sessions.logout_all",
      );
    });

    test.describe("change password", () => {
      test.beforeEach(async ({ page }) => {
        await page.locator("#current_password").fill("secretPassword123#");
        await page.locator("#new_password").fill("newSecretPassword123#");
        await page
          .locator("#new_password_confirmation")
          .fill("newSecretPassword123#");
      });

      test("changes the password", async ({ page, profileUserResponse }) => {
        const putUserPasswordApiMock = await mockApiRequest(
          page,
          "PUT",
          "users/1/password",
          {
            json: profileUserResponse,
            hold: true,
          },
        );

        await page.getByTestId("change-password-save-button").click();
        await putUserPasswordApiMock.waitForRequest();

        await test.step("disables profile tabs while changing the password", async () => {
          for (const tabButton of [
            "base-tab-button",
            "email-tab-button",
            "security-tab-button",
            "others-tab-button",
          ]) {
            await expect(page.getByTestId(tabButton)).toBeDisabled();
          }
          await expect(page.locator("#current_password")).toBeDisabled();
          await expect(page.locator("#new_password")).toBeDisabled();
          await expect(
            page.locator("#new_password_confirmation"),
          ).toBeDisabled();
          await expect(
            page.getByTestId("change-password-save-button"),
          ).toBeDisabled();
          await expect(
            page.getByTestId("logout-all-sessions-button"),
          ).toBeDisabled();
        });

        await putUserPasswordApiMock.release();
        await expectToastAndClose(page, "auth.flash.password_changed");

        const request = await putUserPasswordApiMock.waitForRequest();
        expect(request.postDataJSON()).toEqual({
          new_password: "newSecretPassword123#",
          new_password_confirmation: "newSecretPassword123#",
          current_password: "secretPassword123#",
        });

        await expect(page.locator("#current_password")).toHaveValue("");
        await expect(page.locator("#current_password")).toBeEnabled();
        await expect(page.locator("#new_password")).toHaveValue("");
        await expect(page.locator("#new_password")).toBeEnabled();
        await expect(page.locator("#new_password_confirmation")).toHaveValue(
          "",
        );
        await expect(page.locator("#new_password_confirmation")).toBeEnabled();

        const sessions = page.getByTestId("session-panel");
        await expect(sessions).toHaveCount(2);

        await expect(sessions.nth(0)).toBeVisible();
        await expect(sessions.nth(0)).toContainText("Windows");
        await expect(sessions.nth(0)).toContainText("auth.sessions.current");
        await expect(sessions.nth(0)).toContainText(
          "auth.sessions.browser Chrome",
        );
        await expect(sessions.nth(0)).toContainText(
          "auth.sessions.ip 10.9.1.2",
        );

        await expect(sessions.nth(1)).toBeVisible();
        await expect(sessions.nth(1)).toContainText("iOS");
        await expect(sessions.nth(1)).toContainText("01/23/2022, 16:55");
        await expect(sessions.nth(1)).toContainText(
          "auth.sessions.browser Mobile Safari",
        );
        await expect(sessions.nth(1)).toContainText(
          "auth.sessions.ip 10.9.1.5",
        );
      });

      test("422 error validation messages are shown at the fields", async ({
        page,
      }) => {
        await mockApiRequest(
          page,
          "PUT",
          "users/1/password",
          validationErrors(
            {
              current_password: ["The Current password field is required."],
              new_password: ["The New password field is required."],
              new_password_confirmation: [
                "The New password confirmation field is required.",
              ],
            },
            "The Current password field is required. (and 2 more errors)",
          ),
        );

        await page.getByTestId("change-password-save-button").click();

        await expectToastAndClose(
          page,
          "The Current password field is required. (and 2 more errors)",
        );
        await expect(
          page.getByTestId("security-tab-current-password-field"),
        ).toContainText("The Current password field is required.");
        await expect(page.getByTestId("new-password-field")).toContainText(
          "The New password field is required.",
        );
        await expect(
          page.getByTestId("new-password-confirmation-field"),
        ).toContainText("The New password confirmation field is required.");
      });

      test("500 error clears validation feedback from the earlier 422 response and shows a toast", async ({
        page,
      }) => {
        await mockApiRequest(
          page,
          "PUT",
          "users/1/password",
          validationErrors(
            {
              current_password: ["The Current password field is required."],
              new_password: ["The New password field is required."],
              new_password_confirmation: [
                "The New password confirmation field is required.",
              ],
            },
            "The Current password field is required.",
          ),
        );
        await page.getByTestId("change-password-save-button").click();
        await expectToastAndClose(
          page,
          "The Current password field is required.",
        );
        await expect(
          page.getByTestId("security-tab-current-password-field"),
        ).toContainText("The Current password field is required.");

        await mockApiRequest(page, "PUT", "users/1/password", serverError());
        await expect(page.locator("#current_password")).toHaveValue("");
        await page.locator("#current_password").fill("secretPassword123#");
        await page.locator("#new_password").fill("newSecretPassword123#");
        await page
          .locator("#new_password_confirmation")
          .fill("newSecretPassword123#");
        await page.getByTestId("change-password-save-button").click();

        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);
        await expect(
          page.getByTestId("security-tab-current-password-field"),
        ).not.toContainText("The Current password field is required.");
        await expect(page.getByTestId("new-password-field")).not.toContainText(
          "The New password field is required.",
        );
        await expect(
          page.getByTestId("new-password-confirmation-field"),
        ).not.toContainText("The New password confirmation field is required.");
      });

      test("401 error redirects to the login", async ({ page }) => {
        await mockApiRequest(page, "PUT", "users/1/password", {
          status: 401,
        });

        await page.getByTestId("change-password-save-button").click();

        await expectLoginRedirect(page, "/profile");
      });
    });

    test.describe("logout all other sessions", () => {
      test("logs out of the other sessions", async ({
        page,
        sessionsResponse,
        getSessionsApiMock,
      }) => {
        const deleteSessionsApiMock = await mockApiRequest(
          page,
          "DELETE",
          "sessions",
          {
            status: 204,
            hold: true,
          },
        );
        const getSessionsRequestsAfterChange = getSessionsApiMock.respondWith({
          json: {
            ...sessionsResponse,
            data: sessionsResponse.data.slice(0, 1),
          },
        });

        await page.getByTestId("logout-all-sessions-button").click();
        await deleteSessionsApiMock.waitForRequest();

        await test.step("disables profile tabs while signing out other sessions", async () => {
          for (const tabButton of [
            "base-tab-button",
            "email-tab-button",
            "security-tab-button",
            "others-tab-button",
          ]) {
            await expect(page.getByTestId(tabButton)).toBeDisabled();
          }
          await expect(page.locator("#current_password")).toBeDisabled();
          await expect(page.locator("#new_password")).toBeDisabled();
          await expect(
            page.locator("#new_password_confirmation"),
          ).toBeDisabled();
          await expect(
            page.getByTestId("change-password-save-button"),
          ).toBeDisabled();
          await expect(
            page.getByTestId("logout-all-sessions-button"),
          ).toBeDisabled();
        });

        await deleteSessionsApiMock.release();
        await expectToastAndClose(page, "auth.flash.logout_all_others");
        await getSessionsRequestsAfterChange.waitForRequest();
        const panels = page.getByTestId("session-panel");
        await expect(panels).toHaveCount(1);
        await expect(panels.nth(0)).toBeVisible();
        await expect(panels.nth(0)).toContainText("Windows");
        await expect(panels.nth(0)).toContainText("auth.sessions.current");
        await expect(panels.nth(0)).toContainText(
          "auth.sessions.browser Chrome",
        );
        await expect(panels.nth(0)).toContainText("auth.sessions.ip 10.9.1.2");
      });

      test("500 error shows a server error toast", async ({ page }) => {
        await mockApiRequest(page, "DELETE", "sessions", serverError());

        await page.getByTestId("logout-all-sessions-button").click();

        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);
      });

      test("401 error redirects to the login", async ({ page }) => {
        await mockApiRequest(page, "DELETE", "sessions", {
          status: 401,
        });

        await page.getByTestId("logout-all-sessions-button").click();

        await expectLoginRedirect(page, "/profile");
      });
    });
  });

  test("shows security settings when password changes are disabled", async ({
    page,
    configResponse,
  }) => {
    configResponse.data.user.password_change_allowed = false;

    await page.goto("/profile#tab=security");

    await expect(
      page.getByText("admin.users.roles_and_permissions"),
    ).toBeVisible();
    const roles = page.getByTestId("roles-field");
    await expect(roles).toBeVisible();
    await expect(roles).toContainText("app.roles");
    const dropdown = roles.getByTestId("role-dropdown");
    await expect(dropdown).toContainText("Superuser");
    await expect(dropdown).toContainText("User");
    await expect(dropdown).toHaveClass(/multiselect--disabled/);

    await expect(page.getByTestId("logout-all-sessions-button")).toBeVisible();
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

    const sessions = page.getByTestId("session-panel");
    await expect(sessions).toHaveCount(2);

    await expect(sessions.nth(0)).toBeVisible();
    await expect(sessions.nth(0)).toContainText("Windows");
    await expect(sessions.nth(0)).toContainText("auth.sessions.current");
    await expect(sessions.nth(0)).toContainText("auth.sessions.browser Chrome");
    await expect(sessions.nth(0)).toContainText("auth.sessions.ip 10.9.1.2");

    await expect(sessions.nth(1)).toBeVisible();
    await expect(sessions.nth(1)).toContainText("iOS");
    await expect(sessions.nth(1)).toContainText("01/23/2022, 16:55");
    await expect(sessions.nth(1)).toContainText(
      "auth.sessions.browser Mobile Safari",
    );
    await expect(sessions.nth(1)).toContainText("auth.sessions.ip 10.9.1.5");

    await expect(page.getByTestId("logout-all-sessions-button")).toHaveText(
      "auth.sessions.logout_all",
    );
    await expect(page.getByTestId("logout-all-sessions-button")).toBeEnabled();
  });

  test("shows the available settings for an external user", async ({
    page,
    profileUserResponse,
  }) => {
    profileUserResponse.data.authenticator = "ldap";
    profileUserResponse.data.external_id = "jdo";

    await page.goto("/profile#tab=security");

    await expect(
      page.getByText("admin.users.roles_and_permissions"),
    ).toBeVisible();
    const roles = page.getByTestId("roles-field");
    await expect(roles).toBeVisible();
    await expect(roles).toContainText("app.roles");
    const dropdown = roles.getByTestId("role-dropdown");
    await expect(dropdown).toContainText("Superuser");
    await expect(dropdown).toContainText("User");
    await expect(dropdown).toHaveClass(/multiselect--disabled/);

    await expect(page.getByTestId("logout-all-sessions-button")).toBeVisible();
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

    const sessions = page.getByTestId("session-panel");
    await expect(sessions).toHaveCount(2);

    await expect(sessions.nth(0)).toBeVisible();
    await expect(sessions.nth(0)).toContainText("Windows");
    await expect(sessions.nth(0)).toContainText("auth.sessions.current");
    await expect(sessions.nth(0)).toContainText("auth.sessions.browser Chrome");
    await expect(sessions.nth(0)).toContainText("auth.sessions.ip 10.9.1.2");

    await expect(sessions.nth(1)).toBeVisible();
    await expect(sessions.nth(1)).toContainText("iOS");
    await expect(sessions.nth(1)).toContainText("01/23/2022, 16:55");
    await expect(sessions.nth(1)).toContainText(
      "auth.sessions.browser Mobile Safari",
    );
    await expect(sessions.nth(1)).toContainText("auth.sessions.ip 10.9.1.5");

    await expect(page.getByTestId("logout-all-sessions-button")).toHaveText(
      "auth.sessions.logout_all",
    );
    await expect(page.getByTestId("logout-all-sessions-button")).toBeEnabled();
  });

  test.describe("loading sessions", () => {
    test("shows the overlay without sessions while loading", async ({
      page,
      sessionsResponse,
      getSessionsApiMock,
    }) => {
      getSessionsApiMock.respondWith({ json: sessionsResponse, hold: true });
      await page.goto("/profile#tab=security");
      await getSessionsApiMock.waitForRequest();

      await expect(page.getByTestId("overlay")).toBeVisible();
      await expect(page.getByTestId("session-panel")).toHaveCount(0);
      await expect(page.getByTestId("loading-retry-button")).toHaveCount(0);

      await getSessionsApiMock.release();
      await expect(page.getByTestId("overlay")).toBeHidden();
      await expect(
        page.getByTestId("logout-all-sessions-button"),
      ).toBeVisible();
      await expect(
        page.getByTestId("logout-all-sessions-button"),
      ).toBeEnabled();
    });

    test("500 error offers a retry that reloads the sessions", async ({
      page,
      sessionsResponse,
      getSessionsApiMock,
    }) => {
      getSessionsApiMock.respondWith(serverError());

      await page.goto("/profile#tab=security");
      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);

      await expect(page.getByTestId("overlay")).toBeVisible();
      await expect(page.getByTestId("session-panel")).toHaveCount(0);
      await expect(page.getByTestId("loading-retry-button")).toHaveText(
        "app.reload",
      );

      const retriedSessionsRequest = getSessionsApiMock.respondWith({
        json: sessionsResponse,
      });
      await page.getByTestId("loading-retry-button").click();
      await retriedSessionsRequest.waitForRequest();

      await expect(page.getByTestId("overlay")).toBeHidden();

      const panels = page.getByTestId("session-panel");
      await expect(panels).toHaveCount(2);

      await expect(panels.nth(0)).toBeVisible();
      await expect(panels.nth(0)).toContainText("Windows");
      await expect(panels.nth(0)).toContainText("auth.sessions.current");
      await expect(panels.nth(0)).toContainText("auth.sessions.browser Chrome");
      await expect(panels.nth(0)).toContainText("auth.sessions.ip 10.9.1.2");

      await expect(panels.nth(1)).toBeVisible();
      await expect(panels.nth(1)).toContainText("iOS");
      await expect(panels.nth(1)).toContainText("01/23/2022, 16:55");
      await expect(panels.nth(1)).toContainText(
        "auth.sessions.browser Mobile Safari",
      );
      await expect(panels.nth(1)).toContainText("auth.sessions.ip 10.9.1.5");
    });
  });
});
