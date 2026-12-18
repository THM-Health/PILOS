import { mergeTests } from "@playwright/test";
import { test as userControllerTest } from "../support/fixtures/userController.js";
import { test as roleControllerTest } from "../support/fixtures/roleController.js";
import { test as timezonesTest } from "../support/fixtures/timezones.js";
import { test as sessionControllerTest } from "../support/fixtures/sessionController.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";

import { expectLoginRedirect } from "../support/authRedirects.js";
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

test.describe("Admin users edit others", () => {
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

  test("opens the other settings and sets the tab hash", async ({ page }) => {
    await page.goto("/admin/users/2/edit");

    await page.getByTestId("others-tab-button").click();

    await expect(page).toHaveURL(/\/admin\/users\/2\/edit#tab=others/);
    await expect(page.getByText("admin.users.bbb")).toBeVisible();

    const field = page.getByTestId("bbb-skip-check-audio-field");
    await expect(field).toBeVisible();
    await expect(field).toContainText("admin.users.skip_check_audio");
    await expect(field.locator("#bbb_skip_check_audio")).not.toBeChecked();
    await expect(field.locator("#bbb_skip_check_audio")).toBeEnabled();
  });

  test.describe("save changes", () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/admin/users/2/edit#tab=others");
      await page.locator("#bbb_skip_check_audio").click();
    });

    test("saves the user's other settings", async ({
      page,
      userResponse,
      getUserApiMock,
    }) => {
      userResponse.data.bbb_skip_check_audio = true;
      const postUserApiMock = await mockApiRequest(page, "POST", "users/2", {
        json: userResponse,
        hold: true,
      });

      await page.getByTestId("user-tab-others-save-button").click();
      await postUserApiMock.waitForRequest();
      await expect(page.getByTestId("users-cancel-edit-button")).toBeVisible();
      await expect(
        page.getByTestId("users-reset-password-button"),
      ).toBeVisible();
      await expect(page.getByTestId("users-delete-button")).toBeVisible();

      await test.step("disables user edit controls while saving preferences", async () => {
        for (const tab of ["base", "email", "security", "others"]) {
          await expect(page.getByTestId(`${tab}-tab-button`)).toBeDisabled();
        }
        await expect(
          page.getByTestId("users-cancel-edit-button"),
        ).toBeDisabled();
        await expect(
          page.getByTestId("users-reset-password-button"),
        ).toBeDisabled();
        await expect(page.getByTestId("users-delete-button")).toBeDisabled();

        await expect(page.locator("#bbb_skip_check_audio")).toBeDisabled();
        await expect(
          page.getByTestId("user-tab-others-save-button"),
        ).toBeDisabled();
      });

      const userRequest = getUserApiMock.waitForNextRequest();
      await postUserApiMock.release();
      const request = await postUserApiMock.waitForRequest();
      expect(request.postDataJSON()).toMatchObject({
        bbb_skip_check_audio: true,
      });

      await expect(page).toHaveURL(/\/admin\/users\/2#tab=others/);
      await expect(page).not.toHaveURL(/\/edit/);
      await userRequest;
    });

    test("422 error shows validation feedback in the field", async ({
      page,
    }) => {
      await mockApiRequest(
        page,
        "POST",
        "users/2",
        validationErrors(
          {
            bbb_skip_check_audio: [
              "The bbb skip check audio field is required.",
            ],
          },
          "The bbb skip check audio field is required.",
        ),
      );

      await page.getByTestId("user-tab-others-save-button").click();

      await expectToastAndClose(
        page,
        "The bbb skip check audio field is required.",
      );
      await expect(page.locator("#bbb_skip_check_audio")).toBeChecked();
      await expect(
        page.getByTestId("bbb-skip-check-audio-field"),
      ).toContainText("The bbb skip check audio field is required.");
    });

    test("500 error shows a toast and clears field-validation feedback from the earlier 422 response", async ({
      page,
    }) => {
      const postUserApiMock = await mockApiRequest(
        page,
        "POST",
        "users/2",
        validationErrors(
          {
            bbb_skip_check_audio: [
              "The bbb skip check audio field is required.",
            ],
          },
          "The bbb skip check audio field is required.",
        ),
      );
      const field = page.getByTestId("bbb-skip-check-audio-field");

      await page.getByTestId("user-tab-others-save-button").click();
      await expectToastAndClose(
        page,
        "The bbb skip check audio field is required.",
      );
      await expect(field).toContainText(
        "The bbb skip check audio field is required.",
      );
      expect(postUserApiMock.requests).toHaveLength(1);

      await mockApiRequest(page, "POST", "users/2", serverError());
      await page.getByTestId("user-tab-others-save-button").click();

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);
      await expect(field).not.toContainText(
        "The bbb skip check audio field is required.",
      );
    });

    test("428 error shows the stale dialog and reloads user data", async ({
      page,
      userResponse,
      getUserApiMock,
    }) => {
      userResponse.data.bbb_skip_check_audio = true;
      await mockApiRequest(page, "POST", "users/2", {
        status: 428,
        json: { message: "stale_model", new_model: userResponse.data },
      });

      await expect(page.getByTestId("stale-user-dialog")).toHaveCount(0);
      await page.getByTestId("user-tab-others-save-button").click();

      const dialog = page.getByTestId("stale-user-dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(
        'app.errors.stale_model_{"model":"app.model.user"}',
      );

      const userRequest = getUserApiMock.waitForNextRequest();
      await page.getByTestId("stale-dialog-reload-button").click();

      await expect(page).toHaveURL(/\/admin\/users\/2/);
      await expect(page).not.toHaveURL(/\/edit/);
      await userRequest;
    });

    test("404 error redirects to the users index", async ({
      page,
      getUsersApiMock,
    }) => {
      const usersRequest = getUsersApiMock.waitForNextRequest();
      await mockApiRequest(page, "POST", "users/2", modelNotFound("user", [2]));

      await page.getByTestId("user-tab-others-save-button").click();

      await expect(page).not.toHaveURL(/\/admin\/users\/2\/edit/);
      await expect(page).toHaveURL(/\/admin\/users/);
      await usersRequest;

      await expectToastAndClose(page, [
        'app.flash.model_not_found.title_{"model":"app.model.user"}',
        'app.flash.model_not_found.details_{"ids":"2"}',
      ]);
    });

    test("401 error redirects to the login page", async ({ page }) => {
      await mockApiRequest(page, "POST", "users/2", {
        status: 401,
        json: {},
      });

      await page.getByTestId("user-tab-others-save-button").click();

      await expectLoginRedirect(page, "/admin/users/2/edit");
    });
  });
});
