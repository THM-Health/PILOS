import { test as roomControllerTest } from "../support/fixtures/roomController.js";
import { test as roomTypeControllerTest } from "../support/fixtures/roomTypeController.js";
import { mergeTests } from "@playwright/test";
import { test as userProfileTest } from "../support/fixtures/userProfile.js";
import { test as userControllerTest } from "../support/fixtures/userController.js";
import { test as timezonesTest } from "../support/fixtures/timezones.js";
import { test as sessionControllerTest } from "../support/fixtures/sessionController.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";

import {
  expectLoginRedirect,
  testVisitAsUnauthenticated,
} from "../support/authRedirects.js";
import { serverError } from "../support/api.js";

const test = mergeTests(
  userProfileTest,
  userControllerTest,
  timezonesTest,
  sessionControllerTest,
  roomControllerTest,
  roomTypeControllerTest,
);

test.use({ authenticated: true });

test.describe("User profile", () => {
  test("redirects unauthenticated users to login", async ({ page }) => {
    await testVisitAsUnauthenticated(page, "/profile");
  });

  test("opens the profile from the navigation bar and displays the loaded data", async ({
    page,
    profileUserResponse,
    getProfileUserApiMock,
  }) => {
    getProfileUserApiMock.respondWith({
      json: profileUserResponse,
      hold: true,
    });

    await page.goto("/rooms");

    await page.getByTestId("navbar-user").click();
    const profileLink = page
      .getByTestId("submenu")
      .first()
      .getByTestId("navbar-user-profile");
    await expect(profileLink).toHaveText("app.profile");
    await profileLink.click();

    await expect(page).toHaveURL(/\/profile/);
    await expect(page.getByTestId("user-profile")).toBeVisible();

    await test.step("shows the loading state while opening the profile", async () => {
      await expect(page.getByTestId("overlay")).toBeVisible();
      await expect(page.getByTestId("base-tab-button")).toHaveCount(0);
      await expect(page.getByTestId("email-tab-button")).toHaveCount(0);
      await expect(page.getByTestId("security-tab-button")).toHaveCount(0);
      await expect(page.getByTestId("others-tab-button")).toHaveCount(0);
    });

    await getProfileUserApiMock.release();

    await expect(page.getByTestId("overlay")).toBeHidden();
    await expect(page.getByTestId("base-tab-button")).toBeVisible();
    await expect(page.getByTestId("email-tab-button")).toBeVisible();
    await expect(page.getByTestId("security-tab-button")).toBeVisible();
    await expect(page.getByTestId("others-tab-button")).toBeVisible();
  });

  test("opens the profile with an invalid tab hash", async ({ page }) => {
    await page.goto("/profile#tab=invalid");

    // Base tab is shown
    await expect(page.locator("#firstname")).toBeVisible();

    // Invalid tab hash is cleared
    await expect(page).not.toHaveURL(/#tab=invalid/);
  });

  test("hides edit controls when external_image is true", async ({
    page,
    profileUserResponse,
  }) => {
    profileUserResponse.data.external_image = true;

    await page.goto("/profile");

    await expect(page.getByTestId("profile-image-field")).toBeVisible();
    await expect(page.getByTestId("upload-file-button")).toHaveCount(0);
    await expect(page.getByTestId("delete-image-button")).toHaveCount(0);
  });

  test.describe("loading errors", () => {
    test("500 error offers retry for profile data", async ({
      page,
      profileUserResponse,
      getProfileUserApiMock,
    }) => {
      getProfileUserApiMock.respondWith(serverError());

      await page.goto("/profile");

      await expect(page.getByTestId("overlay")).toBeVisible();
      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);

      // Reload with correct data
      getProfileUserApiMock.respondWith({
        json: profileUserResponse,
      });

      const retryButton = page.getByTestId("loading-retry-button");
      await expect(retryButton).toHaveText("app.reload");
      await retryButton.click();

      await expect(page.getByTestId("overlay")).toBeHidden();
      await expect(page.getByTestId("base-tab-button")).toBeVisible();
    });

    test("401 error on reload redirects to login", async ({
      page,
      getProfileUserApiMock,
    }) => {
      await page.goto("/profile");
      await expect(page.getByTestId("overlay")).toBeHidden();
      await expect(page.getByTestId("base-tab-button")).toBeVisible();

      getProfileUserApiMock.respondWith({ status: 401 });
      await page.reload();

      await expectLoginRedirect(page, "/profile");
    });
  });
});
