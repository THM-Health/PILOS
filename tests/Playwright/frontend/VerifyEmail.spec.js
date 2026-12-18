import { test } from "../support/fixtures/authGeneral.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";
import {
  testVisitAsUnauthenticated,
  expectLoginRedirect,
} from "../support/authRedirects.js";
import {
  validationErrors,
  serverError,
  errorResponse,
} from "../support/api.js";

test.use({ authenticated: true });

test.describe("Verify email", () => {
  test.beforeEach(async ({ configResponse }) => {
    configResponse.data.auth.local = true;
  });

  test("404 page is shown when local auth is disabled", async ({
    page,
    configResponse,
  }) => {
    configResponse.data.auth.local = false;

    await page.goto("/verify_email");

    await expect(page).toHaveURL((url) => url.pathname === "/404");
  });

  test("redirects unauthenticated users to login", async ({ page }) => {
    await testVisitAsUnauthenticated(page, "/verify_email");
  });

  test.describe("verify email", () => {
    test("shows the loading state while verifying the email", async ({
      page,
      postEmailVerifyApiMock,
    }) => {
      postEmailVerifyApiMock.respondWith({ hold: true });

      await page.goto("/verify_email?email=MaxDoe@domain.tld&token=Token123");

      await expect(page.getByText("app.verify_email.title")).toBeVisible();
      await expect(page.getByTestId("overlay")).toBeVisible();

      await postEmailVerifyApiMock.release();

      await expect(page.getByTestId("overlay")).toBeHidden();
    });

    test("verifies the email address with a valid token", async ({
      page,
      postEmailVerifyApiMock,
    }) => {
      postEmailVerifyApiMock.respondWith({ status: 200 });
      await page.goto("/verify_email?email=MaxDoe@domain.tld&token=Token123");

      const request = await postEmailVerifyApiMock.waitForRequest();
      expect(request.method()).toBe("POST");
      expect(request.postDataJSON()).toEqual({
        email: "MaxDoe@domain.tld",
        token: "Token123",
      });

      await expect(page.getByTestId("overlay")).toBeHidden();
      await expect(page.getByTestId("verify-success-message")).toBeVisible();
      await expect(page.getByTestId("verify-success-message")).toContainText(
        "app.verify_email.success",
      );
      await expect(page.getByTestId("verify-invalid-message")).toBeHidden();
      await expect(page.getByTestId("verify-error-message")).toBeHidden();
    });
  });

  test.describe("verify email errors", () => {
    test("422 error shows invalid feedback when verification props are missing", async ({
      page,
      postEmailVerifyApiMock,
    }) => {
      postEmailVerifyApiMock.respondWith(
        validationErrors(
          {
            email: ["The email field is required."],
            token: ["The token field is required."],
          },
          "The email field is required. (and 1 more error)",
        ),
      );

      await page.goto("/verify_email");

      await expect(page.getByTestId("verify-invalid-message")).toContainText(
        "app.verify_email.invalid",
      );
      await expect(page.getByTestId("verify-success-message")).toBeHidden();
      await expect(page.getByTestId("verify-error-message")).toBeHidden();
    });

    test("422 error shows invalid feedback for an invalid token", async ({
      page,
      postEmailVerifyApiMock,
    }) => {
      postEmailVerifyApiMock.respondWith({ status: 422 });

      await page.goto("/verify_email?email=MaxDoe@domain.tld&token=Token123");

      await expect(page.getByTestId("verify-invalid-message")).toContainText(
        "app.verify_email.invalid",
      );
      await expect(page.getByTestId("verify-success-message")).toBeHidden();
      await expect(page.getByTestId("verify-error-message")).toBeHidden();
    });

    test("500 error shows the failure toast", async ({
      page,
      postEmailVerifyApiMock,
    }) => {
      postEmailVerifyApiMock.respondWith(serverError());

      await page.goto("/verify_email?email=MaxDoe@domain.tld&token=Token123");

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);
      await expect(page.getByTestId("verify-error-message")).toContainText(
        "app.verify_email.fail",
      );
      await expect(page.getByTestId("verify-success-message")).toBeHidden();
      await expect(page.getByTestId("verify-invalid-message")).toBeHidden();
    });

    test("429 error shows throttling feedback", async ({
      page,
      postEmailVerifyApiMock,
    }) => {
      postEmailVerifyApiMock.respondWith(
        errorResponse(429, "Too many requests"),
      );

      await page.goto("/verify_email?email=MaxDoe@domain.tld&token=Token123");

      await expectToastAndClose(page, "app.flash.too_many_requests");
      await expect(page.getByTestId("verify-error-message")).toContainText(
        "app.verify_email.fail",
      );
      await expect(page.getByTestId("verify-success-message")).toBeHidden();
      await expect(page.getByTestId("verify-invalid-message")).toBeHidden();
    });

    test("401 error redirects to login", async ({
      page,
      postEmailVerifyApiMock,
    }) => {
      postEmailVerifyApiMock.respondWith({ status: 401 });

      await page.goto("/verify_email?email=MaxDoe@domain.tld&token=Token123");

      await expectLoginRedirect(page, "/verify_email");
    });
  });
});
