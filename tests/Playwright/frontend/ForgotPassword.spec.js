import { mergeTests } from "@playwright/test";
import { test as authGeneralTest } from "../support/fixtures/authGeneral.js";
import { test as roomControllerTest } from "../support/fixtures/roomController.js";
import { test as roomTypeControllerTest } from "../support/fixtures/roomTypeController.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";

import { validationErrors, serverError } from "../support/api.js";

const test = mergeTests(
  authGeneralTest,
  roomControllerTest,
  roomTypeControllerTest,
);

test.describe("Forgot password", () => {
  test.beforeEach(async ({ configResponse }) => {
    configResponse.data.auth.local = true;
  });

  test("404 page is shown when local auth is disabled", async ({
    page,
    configResponse,
  }) => {
    configResponse.data.auth.local = false;

    await page.goto("/forgot_password");

    await expect(page).toHaveURL(/\/404/);
    await expect(page).not.toHaveURL(/forgot_password/);
  });

  test("404 page is shown when password changes are forbidden", async ({
    page,
    configResponse,
  }) => {
    configResponse.data.user.password_change_allowed = false;

    await page.goto("/forgot_password");

    await expect(page).toHaveURL(/\/404/);
    await expect(page).not.toHaveURL(/forgot_password/);
  });

  test.describe("logged in user", () => {
    test.use({ authenticated: true });

    test("redirects to home page with error message", async ({ page }) => {
      await page.goto("/forgot_password");

      await expectToastAndClose(page, "app.flash.guests_only");
      await expect(page).not.toHaveURL(/forgot_password/);
      await expect(page.locator("h1")).toContainText("home.title");
    });
  });

  test.describe("form", () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/forgot_password");
    });

    test("shows empty email field and submit button", async ({ page }) => {
      const emailField = page.getByTestId("email-field");
      await expect(emailField).toContainText("app.email");
      await expect(emailField.locator("#email")).toBeVisible();
      await expect(emailField.locator("#email")).toHaveValue("");
      await expect(page.getByTestId("send-reset-link-button")).toHaveText(
        "auth.send_password_reset_link",
      );
    });

    test("request a password reset", async ({
      page,
      postPasswordEmailApiMock,
    }) => {
      postPasswordEmailApiMock.respondWith({
        json: { message: "Success!" },
        hold: true,
      });

      await page.locator("#email").fill("JohnDoe@domain.tld");
      await page.getByTestId("send-reset-link-button").click();

      await test.step("checks disabled controls while loading", async () => {
        await expect(page.locator("#email")).toBeDisabled();
        await expect(page.getByTestId("send-reset-link-button")).toBeDisabled();
      });

      const forgotPasswordRequest =
        await postPasswordEmailApiMock.waitForRequest();
      expect(forgotPasswordRequest.postDataJSON()).toEqual({
        email: "JohnDoe@domain.tld",
      });
      expect(await forgotPasswordRequest.headerValue("x-xsrf-token")).toBe(
        "test-csrf",
      );

      await postPasswordEmailApiMock.release();
      await expectToastAndClose(page, "Success!");
      await expect(page).not.toHaveURL(/forgot_password/);
      await expect(page.locator("h1")).toContainText("home.title");
    });

    test("422 error shows validation feedback", async ({
      page,
      postPasswordEmailApiMock,
    }) => {
      postPasswordEmailApiMock.respondWith(
        validationErrors(
          { email: ["The email field is required."] },
          "The email field is required",
        ),
      );

      await page.locator("#email").fill("JohnDoe@domain.tld");
      await page.getByTestId("send-reset-link-button").click();

      await expect(page.getByTestId("email-field")).toContainText(
        "The email field is required.",
      );
      await expectToastAndClose(page, "The email field is required");
    });

    test("500 error shows server feedback and clears the earlier 422 validation message", async ({
      page,
      postPasswordEmailApiMock,
    }) => {
      const postPasswordEmailRequestsAfterChange =
        postPasswordEmailApiMock.respondWith(
          validationErrors(
            { email: ["The email field is required."] },
            "The email field is required",
          ),
        );

      await page.locator("#email").fill("JohnDoe@domain.tld");
      await page.getByTestId("send-reset-link-button").click();
      await expect(page.getByTestId("email-field")).toContainText(
        "The email field is required.",
      );
      await expectToastAndClose(page, "The email field is required");

      postPasswordEmailRequestsAfterChange.respondWith(serverError());
      await page.getByTestId("send-reset-link-button").click();

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);
      await expect(page.getByTestId("email-field")).toBeVisible();
      await expect(page.getByTestId("email-field")).not.toContainText(
        "The email field is required.",
      );
    });
  });
});
