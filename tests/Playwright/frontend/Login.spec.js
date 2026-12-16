import { mergeTests } from "@playwright/test";
import { test as authGeneralTest } from "../support/fixtures/authGeneral.js";
import { test as roomControllerTest } from "../support/fixtures/roomController.js";
import { test as roomTypeControllerTest } from "../support/fixtures/roomTypeController.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";

import { mockApiRequest, validationErrors } from "../support/api.js";

const test = mergeTests(
  authGeneralTest,
  roomControllerTest,
  roomTypeControllerTest,
);

test.describe("Login", () => {
  test.describe("tabs", () => {
    test("hides LDAP login when disabled", async ({ page, configResponse }) => {
      configResponse.data.auth.local = true;
      configResponse.data.auth.ldap = false;

      await page.goto("/login");

      await expect(page.getByTestId("login-tab-button-local")).toBeVisible();
      await expect(page.getByTestId("login-tab-button-ldap")).toBeHidden();
    });

    test("hides local login when disabled", async ({
      page,
      configResponse,
    }) => {
      configResponse.data.auth.local = false;
      configResponse.data.auth.ldap = true;

      await page.goto("/login");

      await expect(page.getByTestId("login-tab-button-ldap")).toBeVisible();
      await expect(page.getByTestId("login-tab-button-local")).toBeHidden();
    });

    test("hides Shibboleth login when disabled", async ({
      page,
      configResponse,
    }) => {
      configResponse.data.auth.local = true;
      configResponse.data.auth.shibboleth = false;

      await page.goto("/login");

      await expect(page.getByTestId("login-tab-button-local")).toBeVisible();
      await expect(
        page.getByTestId("login-tab-button-shibboleth"),
      ).toBeHidden();
    });

    test("hides OIDC login when disabled", async ({ page, configResponse }) => {
      configResponse.data.auth.local = true;
      configResponse.data.auth.oidc = false;

      await page.goto("/login");

      await expect(page.getByTestId("login-tab-button-local")).toBeVisible();
      await expect(page.getByTestId("login-tab-button-oidc")).toBeHidden();
    });
  });

  const loginForms = [
    {
      name: "ldap",
      loginPath: "login/ldap",
      userField: "username-field",
      userLabel: "auth.ldap.username",
      userInput: "#ldap-username",
      passwordInput: "#ldap-password",
      userKey: "username",
      userValue: "user",
      wrongCredentials: "These credentials do not match our records.",
    },
    {
      name: "local",
      loginPath: "login/local",
      userField: "email-field",
      userLabel: "app.email",
      userInput: "#local-email",
      passwordInput: "#local-password",
      userKey: "email",
      userValue: "john.doe@domain.tld",
      wrongCredentials: "Password or Email wrong!",
    },
  ];

  for (const form of loginForms) {
    test.describe(`${form.name} login form`, () => {
      test.beforeEach(async ({ page, configResponse }) => {
        configResponse.data.auth[form.name] = true;
        configResponse.data.user.password_change_allowed = false;

        await page.goto("/login");
        await page.getByTestId(`login-tab-button-${form.name}`).click();
      });

      test("shows empty fields and login button", async ({ page }) => {
        const user = page.getByTestId(form.userField);
        await expect(user).toBeVisible();
        await expect(user).toContainText(form.userLabel);
        await expect(user.locator(form.userInput)).toHaveValue("");

        const password = page.getByTestId("password-field");
        await expect(password).toBeVisible();
        await expect(password).toContainText("auth.password");
        await expect(password.locator(form.passwordInput)).toHaveValue("");

        await expect(page.getByTestId("login-button")).toHaveText("auth.login");
      });

      test("logs in with valid credentials", async ({
        page,
        currentUserResponse,
        getCurrentUserApiMock,
        getCsrfCookieApiMock,
      }) => {
        const postLoginApiMock = await mockApiRequest(
          page,
          "POST",
          form.loginPath,
          {
            status: 200,
            hold: true,
          },
        );
        getCurrentUserApiMock.respondWith({ json: currentUserResponse });

        await page.locator(form.userInput).fill(form.userValue);
        await page.locator(form.passwordInput).fill("password");
        const cookieRequest = getCsrfCookieApiMock.waitForNextRequest();
        await page.getByTestId("login-button").click();

        await test.step("disables the sign-in fields and button while logging in", async () => {
          await expect(page.locator(form.userInput)).toBeDisabled();
          await expect(page.locator(form.passwordInput)).toBeDisabled();
          await expect(page.getByTestId("login-button")).toBeDisabled();
          await expect(page.getByTestId("login-button")).toHaveClass(
            /p-button-loading/,
          );
        });

        await cookieRequest;
        const request = await postLoginApiMock.waitForRequest();
        expect(request.postDataJSON()).toEqual({
          [form.userKey]: form.userValue,
          password: "password",
        });
        expect(await request.headerValue("x-xsrf-token")).toBe("test-csrf");

        await postLoginApiMock.release();
        await expectToastAndClose(page, "auth.flash.login");
        await expect(page).toHaveURL(/\/rooms/);
        await expect(page).not.toHaveURL(/\/login/);
      });

      test.describe("errors", () => {
        test.beforeEach(async ({ page }) => {
          await page.locator(form.userInput).fill(form.userValue);
          await page.locator(form.passwordInput).fill("password");
        });

        test("422 error marks the field invalid", async ({ page }) => {
          await mockApiRequest(page, "POST", form.loginPath, {
            status: 422,
            json: {
              message: form.wrongCredentials,
              errors: { [form.userKey]: [form.wrongCredentials] },
            },
          });
          await page.getByTestId("login-button").click();

          await expect(page.getByTestId(form.userField)).toContainText(
            form.wrongCredentials,
          );
          await expect(page.locator(form.userInput)).toHaveAttribute(
            "aria-invalid",
            "true",
          );
        });

        test("422 error replaces messages from the previous attempt", async ({
          page,
        }) => {
          await mockApiRequest(page, "POST", form.loginPath, {
            status: 422,
            json: {
              message: form.wrongCredentials,
              errors: { [form.userKey]: [form.wrongCredentials] },
            },
          });
          await page.getByTestId("login-button").click();
          await expect(page.getByTestId(form.userField)).toContainText(
            form.wrongCredentials,
          );

          await mockApiRequest(
            page,
            "POST",
            form.loginPath,
            validationErrors(
              { password: ["The Password field is required."] },
              "The Password field is required",
            ),
          );
          await page.getByTestId("login-button").click();

          const password = page.getByTestId("password-field");
          await expect(password).toContainText(
            "The Password field is required.",
          );
          await expect(page.locator(form.passwordInput)).toHaveAttribute(
            "aria-invalid",
            "true",
          );

          // Previous error is removed
          await expect(page.getByTestId(form.userField)).toBeVisible();
          await expect(page.getByTestId(form.userField)).not.toContainText(
            form.wrongCredentials,
          );
          await expect(page.locator(form.userInput)).not.toHaveAttribute(
            "aria-invalid",
          );
        });

        test("429 error clears validation feedback from the earlier 422 response and shows throttling feedback", async ({
          page,
        }) => {
          await mockApiRequest(page, "POST", form.loginPath, {
            status: 422,
            json: {
              message: form.wrongCredentials,
              errors: { [form.userKey]: [form.wrongCredentials] },
            },
          });
          await page.getByTestId("login-button").click();
          await expect(page.getByText(form.wrongCredentials)).toBeVisible();

          await mockApiRequest(
            page,
            "POST",
            form.loginPath,
            validationErrors(
              { password: ["The Password field is required."] },
              "The Password field is required",
            ),
          );
          await page.getByTestId("login-button").click();
          await expect(
            page.getByText("The Password field is required."),
          ).toBeVisible();

          await mockApiRequest(page, "POST", form.loginPath, {
            status: 429,
            headers: { "Retry-After": "59" },
            json: { message: "Too Many Attempts." },
          });
          await page.getByTestId("login-button").click();

          await expect(
            page.getByText('auth.throttle_{"count":59,"n":59}'),
          ).toBeVisible();
          await expect(page.getByText(form.wrongCredentials)).toBeHidden();
          await expect(
            page.getByText("The Password field is required."),
          ).toBeHidden();
          await expect(page.locator(form.passwordInput)).not.toHaveAttribute(
            "aria-invalid",
          );
        });

        test("500 error replaces earlier 429 throttling feedback with a failure toast", async ({
          page,
        }) => {
          await mockApiRequest(page, "POST", form.loginPath, {
            status: 429,
            headers: { "Retry-After": "59" },
            json: { message: "Too Many Attempts." },
          });
          await page.getByTestId("login-button").click();
          await expect(
            page.getByText('auth.throttle_{"count":59,"n":59}'),
          ).toBeVisible();

          await mockApiRequest(page, "POST", form.loginPath, { status: 500 });
          await page.getByTestId("login-button").click();

          await expectToastAndClose(page, [
            "app.flash.server_error.empty_message",
            'app.flash.server_error.error_code_{"statusCode":500}',
          ]);
          await expect(
            page.getByText('auth.throttle_{"count":59,"n":59}'),
          ).toBeHidden();
        });

        test("420 error shows the guests-only toast and leaves the login page", async ({
          page,
        }) => {
          await mockApiRequest(page, "POST", form.loginPath, { status: 420 });

          await page.getByTestId("login-button").click();

          await expectToastAndClose(page, "app.flash.guests_only");
          await expect(page).not.toHaveURL(/\/login/);
        });
      });
    });
  }

  test.describe("return to the requested page", () => {
    for (const form of loginForms) {
      test(`redirects after ${form.name} login`, async ({
        page,
        configResponse,
        currentUserResponse,
        getCurrentUserApiMock,
      }) => {
        configResponse.data.auth[form.name] = true;
        const postLoginApiMock = await mockApiRequest(
          page,
          "POST",
          form.loginPath,
          { status: 200 },
        );

        // Visit page that can only be visited by logged in users
        await page.goto("/admin");
        await expect(page).toHaveURL(/\/login\?redirect=\/admin/);

        // User that has the permission to show the admin page
        currentUserResponse.data.permissions = ["admin.view"];
        getCurrentUserApiMock.respondWith({ json: currentUserResponse });

        await page.getByTestId(`login-tab-button-${form.name}`).click();
        await page.locator(form.userInput).fill(form.userValue);
        await page.locator(form.passwordInput).fill("password");
        const loginRequest = postLoginApiMock.waitForNextRequest();
        await page.getByTestId("login-button").click();
        await loginRequest;

        await expectToastAndClose(page, "auth.flash.login");
        await expect(page).toHaveURL((url) => url.pathname === "/admin");
        await expect(page).not.toHaveURL(/\/login/);
      });
    }
  });

  test.describe("local forgot password", () => {
    test.beforeEach(({ configResponse }) => {
      configResponse.data.auth.local = true;
    });

    test("shows enabled fields and forgot password link", async ({ page }) => {
      await page.goto("/login");
      await page.getByTestId("login-tab-button-local").click();

      await expect(page.locator("#local-email")).toBeVisible();
      await expect(page.locator("#local-email")).toBeEnabled();
      await expect(page.locator("#local-password")).toBeVisible();
      await expect(page.locator("#local-password")).toBeEnabled();
      await expect(page.getByTestId("login-button")).toBeVisible();
      await expect(page.getByTestId("login-button")).toBeEnabled();

      const forgot = page.getByTestId("forgot-password-button");
      await expect(forgot).toBeVisible();
      await expect(forgot).toBeEnabled();
      await expect(forgot).toHaveText("auth.forgot_password");
    });

    test("opens the forgot password page", async ({ page }) => {
      await page.goto("/login");
      await page.getByTestId("login-tab-button-local").click();

      await page.getByTestId("forgot-password-button").click();

      await expect(page).toHaveURL(/\/forgot_password/);
      await expect(page).not.toHaveURL(/\/login/);
    });

    test("hides the forgot-password link when local password changes are disabled", async ({
      page,
      configResponse,
    }) => {
      configResponse.data.user.password_change_allowed = false;

      await page.goto("/login");
      await page.getByTestId("login-tab-button-local").click();

      await expect(page.locator("#local-email")).toBeVisible();
      await expect(page.getByTestId("forgot-password-button")).toBeHidden();
    });
  });

  test.describe("already logged in", () => {
    test.use({ authenticated: true });

    test.beforeEach(async ({ currentUserResponse }) => {
      currentUserResponse.data.permissions = ["admin.view"];
    });

    test("redirects to the room index", async ({ page }) => {
      await page.goto("/login");

      await expect(page).toHaveURL(/\/rooms/);
      await expect(page).not.toHaveURL(/\/login/);
    });

    test("redirects to the redirect query", async ({ page }) => {
      await page.goto("/login?redirect=/admin");

      await expect(page).toHaveURL((url) => url.pathname === "/admin");
      await expect(page).not.toHaveURL(/\/login/);
    });
  });

  for (const provider of ["shibboleth", "oidc"]) {
    test.describe(`${provider} authentication`, () => {
      test.beforeEach(async ({ configResponse }) => {
        configResponse.data.auth[provider] = true;
      });

      test("shows redirect button", async ({ page }) => {
        await page.goto("/login");
        await page.getByTestId(`login-tab-button-${provider}`).click();

        const button = page.getByTestId("login-button");
        await expect(button).toContainText(`auth.${provider}.redirect`);
        await expect(button).toHaveAttribute(
          "href",
          `/auth/${provider}/redirect`,
        );
      });

      test("shows redirect button with redirect query", async ({ page }) => {
        await page.goto("/admin");
        await expect(page).toHaveURL(/\/login\?redirect=\/admin/);

        await page.getByTestId(`login-tab-button-${provider}`).click();

        const button = page.getByTestId("login-button");
        await expect(button).toContainText(`auth.${provider}.redirect`);
        await expect(button).toHaveAttribute(
          "href",
          `/auth/${provider}/redirect?redirect=%2Fadmin`,
        );
      });

      test.describe("external login callback", () => {
        test.use({ authenticated: true });

        test("redirects to the room index", async ({ page }) => {
          await page.goto("/external_login");

          await expectToastAndClose(page, "auth.flash.login");
          await expect(page).toHaveURL(/\/rooms/);
          await expect(page).not.toHaveURL(/\/login/);
        });

        test("redirects to the redirect query", async ({
          page,
          currentUserResponse,
        }) => {
          currentUserResponse.data.permissions = ["admin.view"];
          await page.goto("/external_login?redirect=/admin");

          await expect(page).toHaveURL((url) => url.pathname === "/admin");
          await expect(page).not.toHaveURL(/\/login/);
          // Admin page is shown (loading is finished)
          await expect(
            page.getByRole("heading", { name: "admin.title" }),
          ).toBeVisible();
          await expectToastAndClose(page, "auth.flash.login");
        });
      });
    });
  }

  test.describe("external login callback", () => {
    test.describe("guest", () => {
      for (const error of [
        "missing_attributes",
        "shibboleth_session_duplicate_exception",
        "invalid_request",
        "openid_connect_network_exception",
        "openid_connect_exception",
      ]) {
        test(`shows error ${error}`, async ({ page }) => {
          await page.goto(`/external_login?error=${error}`);

          await expect(page.getByText("auth.error.login_failed")).toBeVisible();
          await expect(page.getByText(`auth.error.${error}`)).toBeVisible();

          const button = page.getByTestId("login-button");
          await expect(button).toBeVisible();
          await expect(button).toHaveText("auth.login");
          await expect(button).toHaveAttribute("href", "/login");
          await expect(
            page.locator('a[data-test="login-button"]'),
          ).toBeVisible();
        });
      }
    });

    test.describe("already logged in user", () => {
      test.use({ authenticated: true });

      test("redirects to the room index despite error", async ({ page }) => {
        await page.goto("/external_login?error=invalid_request");

        await expect(page).toHaveURL(/\/rooms/);
        await expect(page).not.toHaveURL(/\/login/);
      });
    });

    test.describe("no_message", () => {
      test.use({ authenticated: true });

      test("redirects without login toast", async ({
        page,
        currentUserResponse,
      }) => {
        currentUserResponse.data.permissions = ["admin.view"];
        await page.goto("/external_login?no_message=1&redirect=/admin");

        await expect(page).toHaveURL((url) => url.pathname === "/admin");
        await expect(page).not.toHaveURL(/\/login/);
        await expect(
          page.getByRole("heading", { name: "admin.title" }),
        ).toBeVisible();
        await expect(page.locator(".p-toast-message")).toHaveCount(0);
      });
    });
  });
});
