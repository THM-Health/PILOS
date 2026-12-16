import { mergeTests } from "@playwright/test";
import { test as userControllerTest } from "../support/fixtures/userController.js";
import { test as roleControllerTest } from "../support/fixtures/roleController.js";
import { test as timezonesTest } from "../support/fixtures/timezones.js";
import { test as sessionControllerTest } from "../support/fixtures/sessionController.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";
import {
  expectAdminBreadcrumbs,
  expectMultiselectOptions,
} from "../support/admin.js";
import {
  testVisitAsUnauthenticated,
  expectLoginRedirect,
} from "../support/authRedirects.js";
import {
  mockApiRequest,
  validationErrors,
  serverError,
} from "../support/api.js";

const test = mergeTests(
  userControllerTest,
  roleControllerTest,
  timezonesTest,
  sessionControllerTest,
);

test.use({ authenticated: true });

test.describe("Admin users new", () => {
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

  test("redirects unauthenticated users to login", async ({ page }) => {
    await testVisitAsUnauthenticated(page, "/admin/users/new");
  });

  test("redirects to the home page without permission to add new users", async ({
    page,
    currentUserResponse,
  }) => {
    currentUserResponse.data.permissions = [
      "admin.view",
      "users.viewAny",
      "users.view",
      "users.update",
      "roles.viewAny",
    ];

    await page.goto("/admin/users/new");

    await expectToastAndClose(page, "app.flash.unauthorized");

    // Check if the welcome page is shown
    await expect(page.locator("h1")).toContainText("home.title");
    await expect(page).toHaveURL((url) => url.pathname === "/");
  });

  test("shows the not-found page when local authentication is disabled", async ({
    page,
    configResponse,
  }) => {
    configResponse.data.auth = {};

    await page.goto("/admin/users/new");

    await expect(page).toHaveURL((url) => url.pathname === "/404");
  });

  test.describe("form", () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/admin/users/new");
      await expect(
        page.getByText("rooms.settings.general.title"),
      ).toBeVisible();
    });

    test("shows the default values in the new user form", async ({ page }) => {
      await expectAdminBreadcrumbs(
        page,
        "admin.breadcrumbs.users.index",
        "admin.breadcrumbs.users.new",
      );

      const firstname = page.getByTestId("firstname-field");
      await expect(firstname).toContainText("app.firstname");
      await expect(firstname.locator("#firstname")).toHaveValue("");

      const lastname = page.getByTestId("lastname-field");
      await expect(lastname).toContainText("app.lastname");
      await expect(lastname.locator("#lastname")).toHaveValue("");

      const email = page.getByTestId("email-field");
      await expect(email).toContainText("app.email");
      await expect(email.locator("#email")).toHaveValue("");

      const locale = page.getByTestId("locale-field");
      await expect(locale).toContainText("admin.users.user_locale");
      await expect(locale.getByTestId("locale-dropdown")).toHaveText("English");

      const timezone = page.getByTestId("timezone-field");
      await expect(timezone).toContainText("admin.users.timezone");
      await expect(timezone.getByTestId("timezone-dropdown")).toHaveText("UTC");

      const roles = page.getByTestId("role-field");
      await expect(roles).toContainText("app.roles");
      await expect(roles.locator(".multiselect__tags")).toContainText(
        "admin.roles.select_roles",
      );
      await expect(roles.getByTestId("role-chip")).toHaveCount(0);

      const generatePassword = page.getByTestId("generate-password-field");
      await expect(generatePassword).toContainText(
        "admin.users.generate_password",
      );
      await expect(generatePassword).toContainText(
        "admin.users.generate_password_description",
      );
      await expect(
        generatePassword.locator("#generate_password"),
      ).not.toBeChecked();

      const password = page.getByTestId("new-password-field");
      await expect(password).toContainText("auth.new_password");
      await expect(password.locator("#new_password")).toHaveValue("");

      const passwordConfirmation = page.getByTestId(
        "new-password-confirmation-field",
      );
      await expect(passwordConfirmation).toContainText(
        "auth.new_password_confirmation",
      );
      await expect(
        passwordConfirmation.locator("#new_password_confirmation"),
      ).toHaveValue("");
    });

    test("breadcrumbs stay the same while typing", async ({ page }) => {
      await page.locator("#firstname").fill("Max");
      await page.locator("#lastname").fill("Doe");

      await expectAdminBreadcrumbs(
        page,
        "admin.breadcrumbs.users.index",
        "admin.breadcrumbs.users.new",
      );
    });

    test("changes the new user's locale", async ({ page }) => {
      await expect(page.getByTestId("locale-dropdown-items")).toHaveCount(0);
      await page.getByTestId("locale-dropdown").click();

      const items = page.getByTestId("locale-dropdown-items");
      await expect(items).toBeVisible();
      const options = items.getByTestId("locale-dropdown-option");
      await expect(options).toHaveText(["Deutsch", "English", "Français"]);
      await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");

      await options.nth(0).click();

      await expect(items).toHaveCount(0);
      await expect(page.getByTestId("locale-dropdown")).toHaveText("Deutsch");
    });

    test("changes the new user's timezone", async ({ page }) => {
      await expect(page.getByTestId("timezone-dropdown-items")).toHaveCount(0);
      await page.getByTestId("timezone-dropdown").click();

      const items = page.getByTestId("timezone-dropdown-items");
      await expect(items).toBeVisible();
      const options = items.getByTestId("timezone-dropdown-option");
      await expect(options).toHaveText([
        "America/New_York",
        "Australia/Sydney",
        "Europe/Berlin",
        "UTC",
      ]);
      await expect(options.nth(3)).toHaveAttribute("aria-selected", "true");

      await options.nth(2).click();

      await expect(items).toHaveCount(0);
      await expect(page.getByTestId("timezone-dropdown")).toHaveText(
        "Europe/Berlin",
      );
    });

    test("selects and removes roles", async ({ page }) => {
      await expect(page.locator(".multiselect__content")).toHaveCount(0);
      await page
        .getByTestId("role-dropdown")
        .locator(".multiselect__tags")
        .click();

      const content = page.locator(".multiselect__content");
      await expect(content).toBeVisible();
      await expectMultiselectOptions(
        content,
        ["Superuser", "Staff", "Students"],
        "admin.roles.no_data",
      );
      await expect(
        content.locator(".multiselect__option").first(),
      ).toContainText("admin.roles.superuser");

      const options = content.locator(".multiselect__option");
      const chips = page.getByTestId("role-dropdown").getByTestId("role-chip");

      await options.nth(1).click();
      await expect(content).toBeVisible();
      await expect(chips).toHaveCount(1);
      await expect(chips.nth(0)).toHaveText("Staff");
      // Cannot be removed
      await expect(chips.nth(0).getByTestId("remove-role-button")).toHaveCount(
        0,
      );

      await options.nth(2).click();
      await expect(content).toBeVisible();
      await expect(chips).toHaveCount(2);
      await expect(chips.nth(0)).toContainText("Staff");
      await expect(
        chips.nth(0).getByTestId("remove-role-button"),
      ).toBeVisible();
      await expect(chips.nth(1)).toContainText("Students");

      await chips.nth(1).getByTestId("remove-role-button").click();

      // Dialog is closed
      await expect(content).toHaveCount(0);
      await expect(chips).toHaveCount(1);
      await expect(chips.nth(0)).toContainText("Staff");
    });

    test("toggles the password fields when changing password generation", async ({
      page,
    }) => {
      await expect(page.getByTestId("new-password-field")).toBeVisible();
      await expect(
        page.getByTestId("new-password-confirmation-field"),
      ).toBeVisible();

      await page.locator("#generate_password").click();

      await expect(page.locator("#generate_password")).toBeChecked();
      await expect(page.getByTestId("new-password-field")).toHaveCount(0);
      await expect(
        page.getByTestId("new-password-confirmation-field"),
      ).toHaveCount(0);
    });
  });

  test.describe("save", () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/admin/users/new");
      await expect(
        page.getByText("rooms.settings.general.title"),
      ).toBeVisible();
    });

    test("adds a user with custom password and 1 role", async ({
      page,
      userResponse,
    }) => {
      await test.step("fills in the user details, role and password", async () => {
        await page.locator("#firstname").fill("Max");
        await page.locator("#lastname").fill("Doe");
        await page.locator("#email").fill("maxdoe@domain.tld");

        await page.getByTestId("locale-dropdown").click();
        await page.getByTestId("locale-dropdown-option").nth(0).click();

        await page.getByTestId("timezone-dropdown").click();
        await page.getByTestId("timezone-dropdown-option").nth(2).click();

        await page
          .getByTestId("role-dropdown")
          .locator(".multiselect__tags")
          .click();
        await page.locator(".multiselect__option").nth(1).click();
        await page
          .getByTestId("role-dropdown")
          .locator(".multiselect__select")
          .click();
        await expect(page.locator(".multiselect__content")).toHaveCount(0);

        await page.locator("#new_password").fill("Password!123");
        await page.locator("#new_password_confirmation").fill("Password!123");
      });

      userResponse.data.id = 20;
      userResponse.data.firstname = "Max";
      userResponse.data.lastname = "Doe";
      userResponse.data.email = "maxdoe@domain.tld";
      userResponse.data.roles = [{ id: 2, name: "Staff" }];
      userResponse.data.locale = "de";
      userResponse.data.timezone = "Europe/Berlin";

      const postUsersApiMock = await mockApiRequest(page, "POST", "users", {
        status: 201,
        hold: true,
        json: userResponse,
      });
      await mockApiRequest(page, "GET", "users/20", { json: userResponse });

      await expect(page.getByTestId("overlay")).toHaveCount(0);
      await expect(page.getByTestId("users-new-save-button")).toHaveText(
        "app.save",
      );
      await page.getByTestId("users-new-save-button").click();

      await test.step("disables the form while creating the user", async () => {
        await expect(page.getByTestId("overlay")).toBeVisible();
        await expect(page.locator("#firstname")).toBeDisabled();
        await expect(page.locator("#lastname")).toBeDisabled();
        await expect(page.locator("#email")).toBeDisabled();
        await expect(
          page.getByTestId("locale-dropdown").locator(".p-select-label"),
        ).toHaveAttribute("aria-disabled", "true");
        await expect(
          page.getByTestId("timezone-dropdown").locator(".p-select-label"),
        ).toHaveAttribute("aria-disabled", "true");
        await expect(page.getByTestId("role-dropdown")).toHaveClass(
          /multiselect--disabled/,
        );
        await expect(page.locator("#generate_password")).toBeDisabled();
        await expect(page.locator("#new_password")).toBeDisabled();
        await expect(page.locator("#new_password_confirmation")).toBeDisabled();
        await expect(page.getByTestId("users-new-save-button")).toBeDisabled();
      });

      await postUsersApiMock.release();

      await test.step("sends the new user details", async () => {
        await expect(postUsersApiMock).toHaveReceivedRequest({
          json: {
            firstname: "Max",
            lastname: "Doe",
            email: "maxdoe@domain.tld",
            user_locale: "de",
            timezone: "Europe/Berlin",
            roles: [2],
            generate_password: false,
            new_password: "Password!123",
            new_password_confirmation: "Password!123",
          },
        });
      });

      await test.step("opens the newly created user", async () => {
        await expect(page).toHaveURL(/\/admin\/users\/20/);
        await expect(page.getByTestId("overlay")).toHaveCount(0);
        await expectAdminBreadcrumbs(
          page,
          "admin.breadcrumbs.users.index",
          'admin.breadcrumbs.users.view_{"firstname":"Max","lastname":"Doe"}',
        );
      });
    });

    test("creates a user with a generated password and multiple roles", async ({
      page,
      userResponse,
      rolesSecondPageResponse,
      getRolesApiMock,
    }) => {
      await test.step("fills in the user details and selects roles and password generation", async () => {
        await page.locator("#firstname").fill("Max");
        await page.locator("#lastname").fill("Doe");
        await page.locator("#email").fill("maxdoe@domain.tld");

        await expect(page.getByTestId("locale-dropdown")).toHaveText("English");
        await expect(page.getByTestId("timezone-dropdown")).toHaveText("UTC");

        await page
          .getByTestId("role-dropdown")
          .locator(".multiselect__tags")
          .click();
        const content = page.locator(".multiselect__content");
        await expect(content).toBeVisible();

        // Switch to next page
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

        const chips = page
          .getByTestId("role-dropdown")
          .getByTestId("role-chip");
        await expect(content).toBeVisible();
        await expect(chips).toHaveCount(2);
        await expect(chips.nth(0)).toContainText("Dean");
        await expect(
          chips.nth(0).getByTestId("remove-role-button"),
        ).toBeVisible();
        await expect(chips.nth(1)).toContainText("Manager");
        await expect(
          chips.nth(1).getByTestId("remove-role-button"),
        ).toBeVisible();

        // Close dialog
        await page.locator(".multiselect__select").click();
        await expect(content).toHaveCount(0);

        await page.locator("#generate_password").click();
      });

      userResponse.data.id = 20;
      userResponse.data.roles = [
        { id: 4, name: "Dean" },
        { id: 6, name: "Manager" },
      ];
      const postUsersApiMock = await mockApiRequest(page, "POST", "users", {
        status: 201,
        json: userResponse,
      });
      await mockApiRequest(page, "GET", "users/20", { json: userResponse });

      await page.getByTestId("users-new-save-button").click();

      await test.step("sends the new user details", async () => {
        await expect(postUsersApiMock).toHaveReceivedRequest({
          json: {
            firstname: "Max",
            lastname: "Doe",
            email: "maxdoe@domain.tld",
            user_locale: "en",
            timezone: "UTC",
            roles: [4, 6],
            generate_password: true,
          },
        });
      });

      await expect(page).toHaveURL(/\/admin\/users\/20/);
    });

    test("roles pagination and loading state", async ({
      page,
      rolesSecondPageResponse,
      getRolesApiMock,
    }) => {
      await page
        .getByTestId("role-dropdown")
        .locator(".multiselect__tags")
        .click();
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
        await expect(page.getByTestId("users-new-save-button")).toBeDisabled();
      });

      await getRolesApiMock.release();
      await getRolesRequestsAfterChange.waitForRequest();

      await expect(page.getByTestId("users-new-save-button")).toBeEnabled();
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
    });
  });

  test.describe("save errors", () => {
    const errorMessages = {
      "firstname-field": "The Firstname field is required.",
      "lastname-field": "The Lastname field is required.",
      "email-field": "The Email field is required.",
      "locale-field": "The user locale field is required.",
      "timezone-field": "The timezone field is required.",
      "role-field": "The Roles field is required.",
      "generate-password-field": "The generate password field is required.",
      "new-password-field":
        "The New password field is required when generate password is false.",
      "new-password-confirmation-field":
        "The new password confirmation field is required.",
    };

    test.beforeEach(async ({ page }) => {
      await page.goto("/admin/users/new");
      await expect(page.getByTestId("locale-dropdown")).toHaveText("English");
      await expect(page.getByTestId("timezone-dropdown")).toHaveText("UTC");

      await page.locator("#firstname").fill("Max");
      await page.locator("#lastname").fill("Doe");
      await page.locator("#email").fill("maxdoe@domain.tld");
      await page.getByTestId("role-dropdown").click();
      await expect(page.locator(".multiselect__content")).toBeVisible();
      await page.locator(".multiselect__option").nth(0).click();
      await page.locator(".multiselect__select").click();
      await expect(page.locator(".multiselect__content")).toHaveCount(0);
      await page.locator("#new_password").fill("Password!123");
      await page.locator("#new_password_confirmation").fill("Password!123");
    });

    test("422 error shows messages at the fields", async ({ page }) => {
      const postUsersApiMock = await mockApiRequest(
        page,
        "POST",
        "users",
        validationErrors(
          {
            firstname: ["The Firstname field is required."],
            lastname: ["The Lastname field is required."],
            email: ["The Email field is required."],
            user_locale: ["The user locale field is required."],
            timezone: ["The timezone field is required."],
            roles: ["The Roles field is required."],
            generate_password: ["The generate password field is required."],
            new_password: [errorMessages["new-password-field"]],
            new_password_confirmation: [
              errorMessages["new-password-confirmation-field"],
            ],
          },
          "The Firstname field is required. (and 8 more errors)",
        ),
      );

      await page.getByTestId("users-new-save-button").click();
      await postUsersApiMock.waitForRequest();

      await expectToastAndClose(
        page,
        "The Firstname field is required. (and 8 more errors)",
      );

      for (const [field, message] of Object.entries(errorMessages)) {
        await expect(page.getByTestId(field)).toContainText(message);
      }
    });

    test("500 error hides validation messages from the earlier 422 response", async ({
      page,
    }) => {
      const postUsersApiMock = await mockApiRequest(
        page,
        "POST",
        "users",
        validationErrors(
          {
            firstname: ["The Firstname field is required."],
            lastname: ["The Lastname field is required."],
            email: ["The Email field is required."],
            user_locale: ["The user locale field is required."],
            timezone: ["The timezone field is required."],
            roles: ["The Roles field is required."],
            generate_password: ["The generate password field is required."],
            new_password: [errorMessages["new-password-field"]],
            new_password_confirmation: [
              errorMessages["new-password-confirmation-field"],
            ],
          },
          "The Firstname field is required.",
        ),
      );
      await page.getByTestId("users-new-save-button").click();
      await postUsersApiMock.waitForRequest();
      await expectToastAndClose(page, "The Firstname field is required.");
      await expect(page.getByTestId("firstname-field")).toContainText(
        errorMessages["firstname-field"],
      );

      const postUsersApiMock2 = await mockApiRequest(
        page,
        "POST",
        "users",
        serverError(),
      );
      await page.getByTestId("users-new-save-button").click();
      await postUsersApiMock2.waitForRequest();

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);

      for (const [field, message] of Object.entries(errorMessages)) {
        await expect(page.getByTestId(field)).not.toContainText(message);
      }
    });

    test("401 error redirects to login", async ({ page }) => {
      await mockApiRequest(page, "POST", "users", { status: 401 });

      await page.getByTestId("users-new-save-button").click();

      await expectLoginRedirect(page, "/admin/users/new");
    });
  });

  test("disables timezone selection and saving while loading", async ({
    page,
    timezonesResponse,
    getTimezonesApiMock,
  }) => {
    getTimezonesApiMock.respondWith({ json: timezonesResponse, hold: true });
    await page.goto("/admin/users/new");
    await expect(page.getByTestId("users-new-save-button")).toBeDisabled();
    await expect(
      page.getByTestId("timezone-dropdown").locator(".p-select-label"),
    ).toHaveAttribute("aria-disabled", "true");

    await getTimezonesApiMock.release();
    await expect(page.getByTestId("overlay")).toBeHidden();
    await expect(
      page.getByTestId("timezone-dropdown").locator(".p-select-label"),
    ).not.toHaveAttribute("aria-disabled", "true");
    await expect(page.getByTestId("users-new-save-button")).toBeEnabled();
  });

  test.describe("load timezones errors", () => {
    test("500 error and reload", async ({
      page,
      timezonesResponse,
      getTimezonesApiMock,
    }) => {
      getTimezonesApiMock.respondWith(serverError());

      await page.goto("/admin/users/new");

      const dropdownLabel = page
        .getByTestId("timezone-dropdown")
        .locator(".p-select-label");

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);

      await expect(page.getByTestId("timezone-dropdown")).toHaveText(
        "admin.users.timezone",
      );
      await expect(dropdownLabel).toHaveAttribute("aria-disabled", "true");
      await expect(page.getByTestId("users-new-save-button")).toBeDisabled();

      // Reload timezones without errors
      const getTimezonesRequestsAfterChange2 = getTimezonesApiMock.respondWith({
        json: timezonesResponse,
      });
      await page.getByTestId("timezone-reload-button").click();
      await getTimezonesRequestsAfterChange2.waitForRequest();

      await expect(page.getByTestId("users-new-save-button")).toBeEnabled();
      await expect(page.getByTestId("timezone-dropdown")).toHaveText("UTC");
      await expect(dropdownLabel).not.toHaveAttribute("aria-disabled", "true");
      await expect(page.getByTestId("timezone-reload-button")).toHaveCount(0);

      await page.getByTestId("timezone-dropdown").click();
      await expect(page.getByTestId("timezone-dropdown-option")).toHaveCount(4);
    });

    test("401 error redirects to login", async ({
      page,
      getTimezonesApiMock,
    }) => {
      getTimezonesApiMock.respondWith({ status: 401 });

      await page.goto("/admin/users/new");

      await expectLoginRedirect(page, "/admin/users/new");
    });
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

    await page.goto("/admin/users/new");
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

    for (const [index, name] of ["Staff", "Students"].entries()) {
      const option = options.nth(index + 1);
      await expect(option).toContainText(name);
      await expect(option).not.toContainText("admin.roles.superuser");
      await expect(option).not.toContainText("admin.roles.automatic");
      await expect(option).not.toHaveClass(/multiselect__option--disabled/);
    }
    await expect(options.nth(1)).not.toHaveClass(
      /multiselect__option--selected/,
    );
  });

  test("disables role selection and saving while loading", async ({
    page,
    rolesResponse,
    getRolesApiMock,
  }) => {
    getRolesApiMock.respondWith({ json: rolesResponse, hold: true });
    await page.goto("/admin/users/new");
    await expect(page.getByTestId("users-new-save-button")).toBeDisabled();
    await expect(page.getByTestId("role-dropdown")).toHaveClass(
      /multiselect--disabled/,
    );

    await getRolesApiMock.release();
    await expect(page.getByTestId("overlay")).toBeHidden();
    await expect(page.getByTestId("role-dropdown")).not.toHaveClass(
      /multiselect--disabled/,
    );
    await expect(page.getByTestId("users-new-save-button")).toBeEnabled();
  });

  test.describe("load roles errors", () => {
    test("500 error and reload", async ({
      page,
      rolesResponse,
      getRolesApiMock,
    }) => {
      getRolesApiMock.respondWith(serverError());

      await page.goto("/admin/users/new");

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);

      await expect(page.getByTestId("role-dropdown")).toHaveClass(
        /multiselect--disabled/,
      );
      await expect(page.getByTestId("users-new-save-button")).toBeDisabled();

      // Reload roles without errors
      const getRolesRequestsAfterChange2 = getRolesApiMock.respondWith({
        json: rolesResponse,
      });
      await page.getByTestId("roles-reload-button").click();
      await getRolesRequestsAfterChange2.waitForRequest();

      await expect(page.getByTestId("role-dropdown")).not.toHaveClass(
        /multiselect--disabled/,
      );
      await expect(page.getByTestId("users-new-save-button")).toBeEnabled();
      await expect(page.getByTestId("roles-reload-button")).toHaveCount(0);

      await page.getByTestId("role-dropdown").click();
      await expect(page.locator(".multiselect__content")).toBeVisible();
      await expect(page.locator(".multiselect__option")).toHaveCount(5);
    });

    test("500 error when switching pages", async ({
      page,
      getRolesApiMock,
    }) => {
      await page.goto("/admin/users/new");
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
      await expect(page.getByTestId("roles-reload-button")).toBeVisible();
      await expect(page.getByTestId("users-new-save-button")).toBeDisabled();
    });

    test("401 error redirects to login", async ({ page, getRolesApiMock }) => {
      getRolesApiMock.respondWith({ status: 401 });

      await page.goto("/admin/users/new");

      await expectLoginRedirect(page, "/admin/users/new");
    });

    test("401 error when switching pages redirects to login", async ({
      page,
      getRolesApiMock,
    }) => {
      await page.goto("/admin/users/new");
      await page.getByTestId("role-dropdown").click();
      await expect(page.locator(".multiselect__content")).toBeVisible();

      getRolesApiMock.respondWith({ status: 401 });
      await page.getByTestId("next-page-button").click();

      await expectLoginRedirect(page, "/admin/users/new");
    });
  });
});
