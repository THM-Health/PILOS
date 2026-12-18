import { mergeTests } from "@playwright/test";
import { test as authGeneralTest } from "../support/fixtures/authGeneral.js";
import { test as roomControllerTest } from "../support/fixtures/roomController.js";
import { test as roomTypeControllerTest } from "../support/fixtures/roomTypeController.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";

import {
  validationErrors,
  serverError,
  errorResponse,
} from "../support/api.js";

const test = mergeTests(
  authGeneralTest,
  roomControllerTest,
  roomTypeControllerTest,
);

test.describe("Password reset", () => {
  test.beforeEach(async ({ configResponse }) => {
    configResponse.data.auth.local = true;
  });

  test("404 page is shown if local auth is disabled", async ({
    page,
    configResponse,
  }) => {
    configResponse.data.auth.local = false;

    await page.goto("/reset_password");

    await expect(page).toHaveURL((url) => url.pathname === "/404");
  });

  test.describe("logged in user", () => {
    test.use({ authenticated: true });

    test("shows error and redirects to home page", async ({ page }) => {
      await page.goto("/reset_password");

      await expectToastAndClose(page, "app.flash.guests_only");

      await expect(page).toHaveURL((url) => url.pathname === "/");
      await expect(page.locator("h1")).toContainText("home.title");
    });
  });

  test.describe("existing user", () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(
        "/reset_password?email=johndoe@domain.tld&token=Token123",
      );
    });

    test("shows the form for an existing user", async ({ page }) => {
      await expect(page.getByText("auth.input_new_password")).toBeVisible();
      await expect(
        page.getByText("auth.input_new_password_new_user"),
      ).toBeHidden();

      const newPassword = page.getByTestId("new-password-field");
      await expect(newPassword).toContainText("auth.new_password");
      await expect(newPassword.locator("#new_password")).toBeVisible();

      const confirmation = page.getByTestId("password-confirmation-field");
      await expect(confirmation).toContainText(
        "auth.new_password_confirmation",
      );
      await expect(
        confirmation.locator("#password_confirmation"),
      ).toBeVisible();

      await expect(page.getByTestId("reset-password-button")).toHaveText(
        "auth.change_password",
      );
    });

    test.describe("submit", () => {
      test.beforeEach(
        async ({
          page,
          currentUserResponse,
          getCurrentUserApiMock,
          postPasswordResetApiMock,
        }) => {
          // The initial current user request must be finished before the user is mocked as logged in
          await expect(page.locator("#new_password")).toBeVisible();
          getCurrentUserApiMock.respondWith({ json: currentUserResponse });

          postPasswordResetApiMock.respondWith({
            status: 200,
            json: { message: "Success!" },
            hold: true,
          });

          await page.locator("#new_password").fill("secretPassword123#");
          await page
            .locator("#password_confirmation")
            .fill("secretPassword123#");
        },
      );

      test("resets the password with a valid token", async ({
        page,
        postPasswordResetApiMock,
        getCurrentUserApiMock,
      }) => {
        const currentUserRequest = getCurrentUserApiMock.waitForNextRequest();
        await page.getByTestId("reset-password-button").click();

        await test.step("disables password fields and the reset button while submitting", async () => {
          await expect(page.locator("#new_password")).toBeDisabled();
          await expect(page.locator("#password_confirmation")).toBeDisabled();
          await expect(
            page.getByTestId("reset-password-button"),
          ).toBeDisabled();
        });

        const request = await postPasswordResetApiMock.waitForRequest();
        expect(request.postDataJSON()).toEqual({
          email: "johndoe@domain.tld",
          password: "secretPassword123#",
          password_confirmation: "secretPassword123#",
          token: "Token123",
        });
        expect(await request.headerValue("x-xsrf-token")).toBe("test-csrf");

        await postPasswordResetApiMock.release();
        await currentUserRequest;
        await expectToastAndClose(page, "Success!");
        await expect(page).toHaveURL((url) => url.pathname === "/");
        await expect(page.locator("h1")).toContainText("home.title");
      });
    });
  });

  test("shows the form for a new user", async ({ page }) => {
    await page.goto(
      "/reset_password?email=johndoe@domain.tld&token=Token123&welcome=true",
    );

    await expect(
      page.getByText("auth.input_new_password_new_user"),
    ).toBeVisible();
    await expect(page.getByTestId("reset-password-button")).toHaveText(
      "auth.set_password",
    );
  });

  test.describe("errors", () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/reset_password");
      await page.locator("#new_password").fill("secretPassword123");
      await page
        .locator("#password_confirmation")
        .fill("newSecretPassword123#");
    });

    test("422 error shows field messages and a toast", async ({
      page,
      postPasswordResetApiMock,
    }) => {
      postPasswordResetApiMock.respondWith(
        validationErrors(
          {
            password: ["The New password field is required."],
            password_confirmation: [
              "The New password confirmation field is required.",
            ],
          },
          "The New password field is required. (and 1 more error)",
        ),
      );

      await page.getByTestId("reset-password-button").click();

      await expect(page.getByTestId("new-password-field")).toContainText(
        "The New password field is required.",
      );
      await expect(
        page.getByTestId("password-confirmation-field"),
      ).toContainText("The New password confirmation field is required.");
      await expectToastAndClose(
        page,
        "The New password field is required. (and 1 more error)",
      );
    });

    test("422 error replaces previous validation messages", async ({
      page,
      postPasswordResetApiMock,
    }) => {
      const postPasswordResetRequestsAfterChange =
        postPasswordResetApiMock.respondWith(
          validationErrors(
            {
              password: ["The New password field is required."],
              password_confirmation: [
                "The New password confirmation field is required.",
              ],
            },
            "The New password field is required. (and 1 more error)",
          ),
        );
      await page.getByTestId("reset-password-button").click();
      await expectToastAndClose(
        page,
        "The New password field is required. (and 1 more error)",
      );

      postPasswordResetRequestsAfterChange.respondWith(
        validationErrors(
          {
            email: ["The Email field is required."],
            token: ["The Token field is required."],
          },
          "The Email field is required. (and 1 more error)",
        ),
      );
      await page.locator("#new_password").fill("newSecretPassword123#");
      await page.getByTestId("reset-password-button").click();

      await expect(
        page.getByText("The Email field is required.", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText("The Token field is required.", { exact: true }),
      ).toBeVisible();
      await expect(page.getByTestId("new-password-field")).not.toContainText(
        "The New password field is required.",
      );
      await expect(
        page.getByTestId("password-confirmation-field"),
      ).not.toContainText("The New password confirmation field is required.");
      await expectToastAndClose(
        page,
        "The Email field is required. (and 1 more error)",
      );
    });

    test("500 error clears validation feedback from the earlier 422 response", async ({
      page,
      postPasswordResetApiMock,
    }) => {
      const postPasswordResetRequestsAfterChange =
        postPasswordResetApiMock.respondWith(
          validationErrors(
            {
              email: ["The Email field is required."],
              token: ["The Token field is required."],
            },
            "The Email field is required. (and 1 more error)",
          ),
        );
      await page.getByTestId("reset-password-button").click();
      await expect(
        page.getByText("The Email field is required.", { exact: true }),
      ).toBeVisible();
      await expectToastAndClose(
        page,
        "The Email field is required. (and 1 more error)",
      );

      postPasswordResetRequestsAfterChange.respondWith(serverError());
      await page.getByTestId("reset-password-button").click();

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);
      await expect(
        page.getByText("The Email field is required.", { exact: true }),
      ).toBeHidden();
      await expect(
        page.getByText("The Token field is required.", { exact: true }),
      ).toBeHidden();
    });

    test("429 error shows too-many-requests feedback", async ({
      page,
      postPasswordResetApiMock,
    }) => {
      postPasswordResetApiMock.respondWith(
        errorResponse(429, "Too many requests"),
      );

      await page.getByTestId("reset-password-button").click();

      await expectToastAndClose(page, "app.flash.too_many_requests");
    });
  });
});
