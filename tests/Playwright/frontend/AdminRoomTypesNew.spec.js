import { mergeTests } from "@playwright/test";
import { test as roomTypeControllerTest } from "../support/fixtures/roomTypeController.js";
import { test as serverPoolControllerTest } from "../support/fixtures/serverPoolController.js";
import { test as roleControllerTest } from "../support/fixtures/roleController.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";
import {
  testVisitAsUnauthenticated,
  expectLoginRedirect,
} from "../support/authRedirects.js";
import {
  roomTypeCheckDefaultRoomSettingCheckboxField,
  expectAdminBreadcrumbs,
  expectRoleChips,
  expectMultiselectOptions,
} from "../support/admin.js";
import { mockApiRequest, serverError } from "../support/api.js";

const test = mergeTests(
  roomTypeControllerTest,
  serverPoolControllerTest,
  roleControllerTest,
);

test.describe("Admin room types new", () => {
  test.use({ authenticated: true });

  test.beforeEach(async ({ currentUserResponse }) => {
    currentUserResponse.data.permissions = [
      "admin.view",
      "roles.viewAny",
      "serverPools.viewAny",
      "roomTypes.view",
      "roomTypes.update",
      "roomTypes.create",
      "roomTypes.delete",
    ];
  });

  test("redirects unauthenticated users to login", async ({ page }) => {
    await testVisitAsUnauthenticated(page, "/admin/room_types/new");
  });

  test("redirects to the home page without permission to add new room types", async ({
    page,
    currentUserResponse,
  }) => {
    currentUserResponse.data.permissions = [
      "admin.view",
      "roles.viewAny",
      "serverPools.viewAny",
      "roomTypes.view",
      "roomTypes.update",
    ];

    await page.goto("/admin/room_types/new");

    // Check if the welcome page is shown
    await expect(page.locator("h1")).toContainText("home.title");
    await expect(page).toHaveURL((url) => url.pathname === "/");
    await expectToastAndClose(page, "app.flash.unauthorized");
  });

  test.describe("empty form", () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/admin/room_types/new");
      await expect(page.locator("#room-type-name")).toBeVisible();
    });

    test("header buttons are hidden", async ({ page }) => {
      await expect(page.getByTestId("room-types-save-button")).toHaveText(
        "app.save",
      );
      await expect(
        page.getByTestId("room-types-cancel-edit-button"),
      ).toHaveCount(0);
      await expect(page.getByTestId("room-types-edit-button")).toHaveCount(0);
      await expect(page.getByTestId("room-types-delete-button")).toHaveCount(0);
    });

    test("breadcrumbs stay the same when the name is changed", async ({
      page,
    }) => {
      await expectAdminBreadcrumbs(
        page,
        "admin.breadcrumbs.room_types.index",
        "admin.breadcrumbs.room_types.new",
      );

      const nameField = page.getByTestId("room-type-name-field");
      await expect(nameField).toBeVisible();
      await expect(nameField).toContainText("app.model_name");
      await expect(nameField.locator("#room-type-name")).toHaveValue("");
      await nameField.locator("#room-type-name").fill("Exam 01");

      await expectAdminBreadcrumbs(
        page,
        "admin.breadcrumbs.room_types.index",
        "admin.breadcrumbs.room_types.new",
      );
      await expect(
        page.getByTestId("preview-field").getByTestId("room-type-badge"),
      ).toHaveText("rooms.index.room_component.room_type:Exam 01");
    });

    test("description", async ({ page }) => {
      const field = page.getByTestId("description-field");
      await expect(field).toBeVisible();
      await expect(field).toContainText("app.description");
      await expect(field.locator("#description")).toHaveValue("");
      await field
        .locator("#description")
        .fill("Room type description for room type Exam 01");
      await expect(field.locator("#description")).toHaveValue(
        "Room type description for room type Exam 01",
      );
    });

    test("color selection", async ({ page }) => {
      const selected = /\bselected\b/;
      const notSelected = /^(?!.*\bselected\b)/;

      const colorField = page.getByTestId("color-field");
      await expect(colorField).toBeVisible();
      await expect(colorField).toContainText("admin.room_types.color");
      await expect(colorField).toContainText("admin.room_types.custom_color");

      const buttons = colorField.getByTestId("color-button");
      await expect(buttons).toHaveCount(10);
      for (let i = 0; i < 10; i++) {
        await expect(buttons.nth(i)).toHaveAttribute("role", "button");
        await expect(buttons.nth(i)).toHaveClass(/cursor-pointer/);
        await expect(buttons.nth(i)).not.toHaveClass(/pointer-events-none/);
        await expect(buttons.nth(i)).not.toHaveClass(/opacity-80/);
        await expect(buttons.nth(i)).toHaveClass(
          i === 0 ? selected : notSelected,
        );
      }

      // Clear custom color and check that no color button is selected
      const customColor = colorField.locator("#custom-color");
      await expect(customColor).toHaveValue("#6366f1");
      await expect(customColor).toBeEnabled();
      await customColor.clear();
      for (let i = 0; i < 10; i++) {
        await expect(buttons.nth(i)).toHaveClass(notSelected);
      }

      // Set custom color and check that the matching color button is selected
      await customColor.fill("#ef4444");
      for (let i = 0; i < 10; i++) {
        await expect(buttons.nth(i)).toHaveClass(
          i === 7 ? selected : notSelected,
        );
      }
    });

    test("preview shows the selected color and the name", async ({ page }) => {
      const previewField = page.getByTestId("preview-field");
      await expect(previewField).toBeVisible();
      await expect(previewField).toContainText("admin.room_types.preview");

      await page.locator("#room-type-name").fill("Exam 01");
      await page.locator("#custom-color").fill("#ef4444");

      const badge = previewField.getByTestId("room-type-badge");
      await expect(badge).toHaveCSS("background-color", "rgb(239, 68, 68)");
      await expect(badge).toHaveText(
        "rooms.index.room_component.room_type:Exam 01",
      );
    });

    test("server pool options and selection", async ({ page }) => {
      await expect(page.getByTestId("server-pool-dropdown")).not.toHaveClass(
        /multiselect--disabled/,
      );
      await expect(page.getByTestId("room-types-save-button")).toBeEnabled();

      const content = page.locator(".multiselect__content");
      await expect(content).toBeHidden();

      const field = page.getByTestId("server-pool-field");
      await expect(field).toBeVisible();
      await expect(field).toContainText("app.server_pool");
      const dropdown = field.getByTestId("server-pool-dropdown");
      await expect(dropdown.locator(".multiselect__tags")).toContainText(
        "admin.room_types.select_server_pool",
      );
      await dropdown.locator(".multiselect__tags").click();

      await expect(content).toBeVisible();
      await expectMultiselectOptions(
        content,
        ["Test", "Production"],
        "admin.server_pools.no_data",
      );

      await content.locator(".multiselect__option").nth(1).click();

      await expect(content).toBeHidden();
      await expect(dropdown.locator(".multiselect__tags")).toContainText(
        "Production",
      );
    });

    test("restrict, max participants and max duration", async ({ page }) => {
      const restrictField = page.getByTestId("restrict-field");
      await expect(restrictField).toBeVisible();
      await expect(restrictField).toContainText("admin.room_types.restrict");
      await expect(restrictField.locator("#restrict")).not.toBeChecked();
      await expect(restrictField.locator("#restrict")).toBeEnabled();

      await expect(page.getByTestId("role-field")).toHaveCount(0);

      const maxParticipantsField = page.getByTestId("max-participants-field");
      await expect(maxParticipantsField).toBeVisible();
      await expect(maxParticipantsField).toContainText(
        "admin.room_types.max_participants",
      );
      await expect(
        maxParticipantsField.locator("#max-participants"),
      ).toHaveValue("");
      await maxParticipantsField.locator("#max-participants").fill("100");
      await expect(
        maxParticipantsField.getByTestId("clear-max-participants-button"),
      ).toBeVisible();
      await expect(
        maxParticipantsField.getByTestId("clear-max-participants-button"),
      ).toBeEnabled();

      const maxDurationField = page.getByTestId("max-duration-field");
      await expect(maxDurationField).toBeVisible();
      await expect(maxDurationField).toContainText(
        "admin.room_types.max_duration",
      );
      await expect(maxDurationField.locator("#max-duration")).toHaveValue("");
      await maxDurationField.locator("#max-duration").fill("120");
      await expect(
        maxDurationField.getByTestId("clear-max-duration-button"),
      ).toBeVisible();
      await expect(
        maxDurationField.getByTestId("clear-max-duration-button"),
      ).toBeEnabled();
    });

    test("shows default room settings headings", async ({ page }) => {
      await expect(
        page.getByText("admin.room_types.default_room_settings.title"),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "rooms.settings.general.title" }),
      ).toBeVisible();
      await expect(
        page.getByText("rooms.settings.video_conference.title"),
      ).toBeVisible();
      await expect(
        page.getByText("rooms.settings.recordings.title"),
      ).toBeVisible();
      await expect(
        page.getByText("rooms.settings.restrictions.title"),
      ).toBeVisible();
      await expect(
        page.getByText("rooms.settings.participants.title"),
      ).toBeVisible();
      await expect(
        page.getByText("rooms.settings.advanced.title"),
      ).toBeVisible();
    });

    const sections = [
      [
        "general",
        [
          ["has-access-code", "rooms.settings.general.has_access_code", true],
          ["allow-guests", "rooms.settings.general.allow_guests", false],
        ],
      ],
      [
        "video_conference",
        [
          [
            "everyone-can-start",
            "rooms.settings.video_conference.everyone_can_start",
            false,
          ],
          [
            "mute-on-start",
            "rooms.settings.video_conference.mute_on_start",
            false,
          ],
        ],
      ],
      [
        "recordings",
        [
          [
            "record-attendance",
            "rooms.settings.recordings.record_attendance",
            false,
          ],
          [
            "record",
            "rooms.settings.recordings.record_video_conference",
            false,
          ],
          [
            "auto-start-recording",
            "rooms.settings.recordings.auto_start_recording",
            false,
          ],
        ],
      ],
      [
        "restrictions",
        [
          [
            "disable-cam",
            "rooms.settings.restrictions.lock_settings_disable_cam",
            false,
          ],
          [
            "webcams-only-for-moderator",
            "rooms.settings.restrictions.webcams_only_for_moderator",
            false,
          ],
          [
            "disable-mic",
            "rooms.settings.restrictions.lock_settings_disable_mic",
            false,
          ],
          [
            "disable-public-chat",
            "rooms.settings.restrictions.lock_settings_disable_public_chat",
            false,
          ],
          [
            "disable-private-chat",
            "rooms.settings.restrictions.lock_settings_disable_private_chat",
            false,
          ],
          [
            "disable-note",
            "rooms.settings.restrictions.lock_settings_disable_note",
            false,
          ],
          [
            "hide-user-list",
            "rooms.settings.restrictions.lock_settings_hide_user_list",
            false,
          ],
        ],
      ],
      [
        "participants",
        [
          [
            "allow-membership",
            "rooms.settings.participants.allow_membership",
            false,
          ],
        ],
      ],
    ];
    for (const [section, fields] of sections) {
      test(`shows default ${section} settings`, async ({ page }) => {
        for (const [field, text, value] of fields) {
          const fieldLocator = page.getByTestId(`${field}-field`);
          await expect(fieldLocator).toBeVisible();
          await expect(fieldLocator).toContainText(text);
          await roomTypeCheckDefaultRoomSettingCheckboxField(
            page,
            field,
            value,
            false,
            false,
          );
        }
      });
    }

    test("default lobby setting", async ({ page }) => {
      const lobbyField = page.getByTestId("lobby-field");
      await expect(lobbyField).toBeVisible();
      await expect(lobbyField).toContainText(
        "rooms.settings.video_conference.lobby.title",
      );

      const disabledField = lobbyField.getByTestId("lobby-disabled-field");
      await expect(disabledField).toBeVisible();
      await expect(disabledField).toContainText("app.disabled");
      await expect(disabledField.locator("#lobby-disabled")).toBeChecked();
      await expect(disabledField.locator("#lobby-disabled")).toBeEnabled();

      const enabledField = lobbyField.getByTestId("lobby-enabled-field");
      await expect(enabledField).toBeVisible();
      await expect(enabledField).toContainText("app.enabled");
      await expect(enabledField.locator("#lobby-enabled")).not.toBeChecked();
      await expect(enabledField.locator("#lobby-enabled")).toBeEnabled();

      const onlyForGuestsField = lobbyField.getByTestId(
        "lobby-only-for-guests-field",
      );
      await expect(onlyForGuestsField).toBeVisible();
      await expect(onlyForGuestsField).toContainText(
        "rooms.settings.video_conference.lobby.only_for_guests_enabled",
      );
      await expect(
        onlyForGuestsField.locator("#lobby-only-for-guests"),
      ).not.toBeChecked();
      await expect(
        onlyForGuestsField.locator("#lobby-only-for-guests"),
      ).toBeEnabled();

      await expect(lobbyField.getByTestId("lobby-enforced")).toHaveText(
        "admin.room_types.default_room_settings.default",
      );
    });

    test("default role setting", async ({ page }) => {
      const roleField = page.getByTestId("default-role-field");
      await expect(roleField).toBeVisible();
      await expect(roleField).toContainText(
        "rooms.settings.participants.default_role.title",
      );
      await expect(roleField).toContainText(
        "rooms.settings.participants.default_role.only_logged_in",
      );
      const roleButtons = roleField.getByTestId("default-role-default-button");
      await expect(roleButtons).toHaveCount(2);
      await expect(roleButtons.nth(0)).toHaveText("rooms.roles.participant");
      await expect(roleButtons.nth(0)).toHaveAttribute("aria-pressed", "true");
      await expect(roleButtons.nth(1)).toHaveText("rooms.roles.moderator");
      await expect(roleButtons.nth(1)).not.toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(roleField.getByTestId("default-role-enforced")).toHaveText(
        "admin.room_types.default_room_settings.default",
      );
    });

    test("default visibility setting", async ({ page }) => {
      const visibilityField = page.getByTestId("visibility-field");
      await expect(visibilityField).toBeVisible();
      await expect(visibilityField).toContainText(
        "rooms.settings.advanced.visibility",
      );
      const visibilityButtons = visibilityField.getByTestId(
        "visibility-default-button",
      );
      await expect(visibilityButtons).toHaveCount(2);
      await expect(visibilityButtons.nth(0)).toHaveText(
        "rooms.settings.advanced.visibility.private",
      );
      await expect(visibilityButtons.nth(0)).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(visibilityButtons.nth(1)).toHaveText(
        "rooms.settings.advanced.visibility.public",
      );
      await expect(visibilityButtons.nth(1)).not.toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await visibilityButtons.nth(1).click();
      await expect(visibilityButtons.nth(1)).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(
        visibilityField.getByTestId("visibility-enforced"),
      ).toHaveText("admin.room_types.default_room_settings.default");
    });

    test("bbb api parameters", async ({ page }) => {
      await expect(
        page.getByText("admin.room_types.bbb_api.title"),
      ).toBeVisible();

      const createField = page.getByTestId("create-parameters-field");
      await expect(createField).toBeVisible();
      await expect(createField).toContainText(
        "admin.room_types.bbb_api.create_parameters",
      );
      await expect(createField).toContainText(
        "admin.room_types.bbb_api.create_parameters_description",
      );
      await expect(createField.locator("#create-parameters")).toHaveValue("");
      await createField
        .locator("#create-parameters")
        .fill("meetingLayout=PRESENTATION_FOCUS\nmeta_category=FINANCE");
      await expect(createField.locator("#create-parameters")).toHaveValue(
        "meetingLayout=PRESENTATION_FOCUS\nmeta_category=FINANCE",
      );

      const joinField = page.getByTestId("join-parameters-field");
      await expect(joinField).toBeVisible();
      await expect(joinField).toContainText(
        "admin.room_types.bbb_api.join_parameters",
      );
      await expect(joinField).toContainText(
        "admin.room_types.bbb_api.join_parameters_description",
      );
      await expect(joinField.locator("#join-parameters")).toHaveValue("");
      await joinField
        .locator("#join-parameters")
        .fill("enforceLayout=PRESENTATION_ONLY");
      await expect(joinField.locator("#join-parameters")).toHaveValue(
        "enforceLayout=PRESENTATION_ONLY",
      );
    });
  });

  test("saves the new room type and opens its view", async ({
    page,
    roomTypeResponse,
    serverPoolsResponse,
  }) => {
    Object.assign(roomTypeResponse.data, {
      id: 30,
      name: "Exam 01",
      description: "Room type description for room type Exam 01",
      color: "#ef4444",
      server_pool: serverPoolsResponse.data[1],
    });

    const getCreatedRoomTypeApiMock = await mockApiRequest(
      page,
      "GET",
      "roomTypes/30",
      { json: roomTypeResponse },
    );

    const postRoomTypesApiMock = await mockApiRequest(
      page,
      "POST",
      "roomTypes",
      {
        status: 201,
        json: roomTypeResponse,
        hold: true,
      },
    );

    await test.step("fills in the room type and its default settings", async () => {
      await page.goto("/admin/room_types/new");
      await expect(page.locator("#room-type-name")).toBeVisible();

      await page.locator("#room-type-name").fill("Exam 01");
      await page
        .locator("#description")
        .fill("Room type description for room type Exam 01");
      await page.locator("#custom-color").fill("#ef4444");

      await page.getByTestId("server-pool-dropdown").click();
      await page.locator(".multiselect__option").nth(1).click();

      await page.locator("#max-participants").fill("100");
      await page.locator("#max-duration").fill("120");

      await page.locator("#allow-guests-default").click();
      await page.getByTestId("allow-guests-enforced").click();
      await page.locator("#mute-on-start-default").click();
      await page.getByTestId("mute-on-start-enforced").click();
      await page.locator("#lobby-only-for-guests").click();
      await page.getByTestId("lobby-enforced").click();
      await page.locator("#webcams-only-for-moderator-default").click();
      await page.getByTestId("disable-mic-enforced").click();
      await page.locator("#disable-public-chat-default").click();
      await page.locator("#disable-note-default").click();
      await page.getByTestId("disable-note-enforced").click();
      await page.locator("#hide-user-list-default").click();
      await page.getByTestId("allow-membership-enforced").click();
      await page.getByTestId("visibility-default-button").nth(1).click();

      await page
        .locator("#create-parameters")
        .fill(
          "meetingLayout=PRESENTATION_FOCUS\nmeta_category=FINANCE\ndisabledFeatures=learningDashboard,virtualBackgrounds",
        );
      await page
        .locator("#join-parameters")
        .fill(
          "enforceLayout=PRESENTATION_ONLY\nwebcamBackgroundURL=https://example.com/background.png\nexcludeFromDashboard=true\nuserdata-bbb_hide_presentation_on_join=true",
        );
    });

    await page.getByTestId("room-types-save-button").click();

    await test.step("disables the form while saving", async () => {
      const settingFields = [
        "has-access-code",
        "allow-guests",
        "everyone-can-start",
        "mute-on-start",
        "record-attendance",
        "record",
        "auto-start-recording",
        "disable-cam",
        "webcams-only-for-moderator",
        "disable-mic",
        "disable-public-chat",
        "disable-private-chat",
        "disable-note",
        "hide-user-list",
        "allow-membership",
      ];
      const inputs = [
        page.locator("#room-type-name"),
        page.locator("#description"),
        page.locator("#custom-color"),
        page.locator("#restrict"),
        page.locator("#max-participants"),
        page.getByTestId("clear-max-participants-button"),
        page.locator("#max-duration"),
        page.getByTestId("clear-max-duration-button"),
        ...settingFields.flatMap((field) => [
          page.locator(`#${field}-default`),
          page.getByTestId(`${field}-enforced`),
        ]),
        page.locator("#lobby-disabled"),
        page.locator("#lobby-enabled"),
        page.locator("#lobby-only-for-guests"),
        page.getByTestId("lobby-enforced"),
        page.getByTestId("default-role-default-button"),
        page.getByTestId("default-role-enforced"),
        page.getByTestId("visibility-default-button"),
        page.getByTestId("visibility-enforced"),
      ];

      for (const input of inputs) {
        const elements = await input.all();
        expect(elements.length).toBeGreaterThan(0);
      }

      const colorButtons = page.getByTestId("color-button");
      await expect(colorButtons).toHaveCount(10);
      for (let i = 0; i < 10; i++) {
        await expect(colorButtons.nth(i)).toHaveAttribute("role", "button");
        await expect(colorButtons.nth(i)).toHaveClass(
          /pointer-events-none opacity-80/,
        );
        await expect(colorButtons.nth(i)).not.toHaveClass(/cursor-pointer/);
      }
      await expect(page.getByTestId("default-role-default-button")).toHaveCount(
        2,
      );
      await expect(page.getByTestId("visibility-default-button")).toHaveCount(
        2,
      );

      await expect(page.getByTestId("overlay")).toBeVisible();
      for (const input of inputs) {
        const elements = await input.all();
        for (const element of elements) {
          await expect(element).toBeDisabled();
        }
      }

      await expect(page.getByTestId("server-pool-dropdown")).toHaveClass(
        /multiselect--disabled/,
      );

      await expect(page.getByTestId("room-types-save-button")).toBeDisabled();

      await expect(
        page.getByTestId("clear-max-participants-button"),
      ).toBeVisible();
      await expect(page.getByTestId("clear-max-duration-button")).toBeVisible();
    });

    await test.step("sends the configured room type", async () => {
      const expectedRequestBody = {
        ...roomTypeResponse.data,
        server_pool: roomTypeResponse.data.server_pool.id,
        roles: roomTypeResponse.data.roles.map((role) => role.id),
      };
      delete expectedRequestBody.id;
      delete expectedRequestBody.model_name;
      await expect(postRoomTypesApiMock).toHaveReceivedRequest({
        json: expectedRequestBody,
      });
    });

    await test.step("opens the newly created room type", async () => {
      await postRoomTypesApiMock.release();
      await getCreatedRoomTypeApiMock.waitForRequest();
      await expect(page).toHaveURL(/\/admin\/room_types\/30$/);
      await expect(page.getByTestId("overlay")).toBeHidden();
      await expectAdminBreadcrumbs(
        page,
        "admin.breadcrumbs.room_types.index",
        'admin.breadcrumbs.room_types.view_{"name":"Exam 01"}',
      );
    });
  });

  test.describe("restricted to roles", () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/admin/room_types/new");
      await expect(page.locator("#room-type-name")).toBeVisible();
      const restrictField = page.getByTestId("restrict-field");
      await expect(restrictField).toContainText("admin.room_types.restrict");
      await expect(restrictField.locator("#restrict")).not.toBeChecked();
      await expect(restrictField.locator("#restrict")).toBeEnabled();
      await page.locator("#restrict").click();
    });

    test("loads the next page of roles", async ({
      page,
      rolesSecondPageResponse,
      getRolesApiMock,
    }) => {
      await page.getByTestId("role-dropdown").click();
      const content = page.locator(".multiselect__content");
      await expect(content).toBeVisible();

      await expect(content.getByTestId("previous-page-button")).toContainText(
        "app.previous_page",
      );
      await expect(content.getByTestId("previous-page-button")).toBeDisabled();
      await expect(content.getByTestId("next-page-button")).toContainText(
        "app.next_page",
      );
      await expect(content.getByTestId("next-page-button")).toBeEnabled();

      getRolesApiMock.respondWith({
        json: rolesSecondPageResponse,
        hold: true,
      });
      await content.getByTestId("next-page-button").click();

      // Check loading
      await test.step("disables role pagination and selection while loading the next page", async () => {
        await expect(
          content.getByTestId("previous-page-button"),
        ).toBeDisabled();
        await expect(content.getByTestId("next-page-button")).toBeDisabled();
        await expect(page.getByTestId("role-dropdown")).toHaveClass(
          /multiselect--disabled/,
        );
        await expect(page.getByTestId("room-types-save-button")).toBeDisabled();
      });

      await getRolesApiMock.release();

      await expect(content).toBeVisible();
      await expect(content.getByTestId("previous-page-button")).toBeEnabled();
      await expect(content.getByTestId("next-page-button")).toBeDisabled();
      await expectMultiselectOptions(
        content,
        ["Dean", "Faculty", "Manager"],
        "admin.roles.no_data",
      );
    });

    test("selects roles and closes the dropdown", async ({
      page,
      rolesSecondPageResponse,
      getRolesApiMock,
    }) => {
      getRolesApiMock.respondWith({
        json: rolesSecondPageResponse,
      });
      await page.getByTestId("role-dropdown").click();
      const content = page.locator(".multiselect__content");
      await content.getByTestId("next-page-button").click();
      await expect(
        content.locator(".multiselect__option").nth(0),
      ).toContainText("Dean");

      await content.locator(".multiselect__option").nth(0).click();
      await content.locator(".multiselect__option").nth(2).click();

      await expect(content).toBeVisible();
      await expectRoleChips(page, ["Dean", "Manager"]);

      // Close dropdown
      await page.locator(".multiselect__select").nth(1).click();
      await expect(content).toBeHidden();
    });

    test("saves the room type with the selected roles", async ({
      page,
      roomTypeResponse,
      serverPoolsResponse,
      rolesSecondPageResponse,
      getRolesApiMock,
    }) => {
      Object.assign(roomTypeResponse.data, {
        id: 30,
        description: "",
        color: "#6366f1",
        server_pool: serverPoolsResponse.data[0],
        max_participants: null,
        max_duration: null,
        create_parameters: null,
        join_parameters: null,
        restrict: true,
        roles: [
          { id: 4, name: "Dean" },
          { id: 6, name: "Manager" },
        ],
        mute_on_start_default: false,
        mute_on_start_enforced: false,
        lock_settings_disable_cam_default: false,
        lock_settings_disable_cam_enforced: false,
        webcams_only_for_moderator_default: false,
        webcams_only_for_moderator_enforced: false,
        lock_settings_disable_mic_default: false,
        lock_settings_disable_mic_enforced: false,
        lock_settings_disable_private_chat_default: false,
        lock_settings_disable_private_chat_enforced: false,
        lock_settings_disable_public_chat_default: false,
        lock_settings_disable_public_chat_enforced: false,
        lock_settings_disable_note_default: false,
        lock_settings_disable_note_enforced: false,
        lock_settings_hide_user_list_default: false,
        lock_settings_hide_user_list_enforced: false,
        everyone_can_start_default: false,
        everyone_can_start_enforced: false,
        allow_membership_default: false,
        allow_membership_enforced: false,
        allow_guests_default: false,
        allow_guests_enforced: false,
        default_role_default: 1,
        default_role_enforced: false,
        lobby_default: 0,
        lobby_enforced: false,
        visibility_default: 0,
        visibility_enforced: false,
        record_attendance_default: false,
        record_attendance_enforced: false,
        record_default: false,
        record_enforced: false,
        auto_start_recording_default: false,
        auto_start_recording_enforced: false,
        has_access_code_default: true,
        has_access_code_enforced: false,
      });
      await mockApiRequest(page, "GET", "roomTypes/30", {
        json: roomTypeResponse,
      });

      await test.step("selects the room type settings and roles", async () => {
        await page.locator("#room-type-name").fill("Exam");
        await page.getByTestId("server-pool-dropdown").click();
        await page.locator(".multiselect__option").nth(0).click();
        await expect(
          page
            .getByTestId("server-pool-dropdown")
            .locator(".multiselect__tags"),
        ).toContainText("Test");

        getRolesApiMock.respondWith({
          json: rolesSecondPageResponse,
        });
        await page.getByTestId("role-dropdown").click();
        const content = page.locator(".multiselect__content");
        await content.getByTestId("next-page-button").click();
        await content.locator(".multiselect__option").nth(0).click();
        await content.locator(".multiselect__option").nth(2).click();
        await expectRoleChips(page, ["Dean", "Manager"]);
        await page.locator(".multiselect__select").nth(1).click();
        await expect(content).toBeHidden();
      });

      const postRoomTypesApiMock = await mockApiRequest(
        page,
        "POST",
        "roomTypes",
        {
          status: 201,
          json: roomTypeResponse,
          hold: true,
        },
      );

      await expect(page.getByTestId("overlay")).toBeHidden();
      await page.getByTestId("room-types-save-button").click();

      await test.step("disables role selection while creating the room type", async () => {
        await expect(page.getByTestId("overlay")).toBeVisible();
        await expect(page.locator("#restrict")).toBeDisabled();
        await expect(page.getByTestId("role-dropdown")).toHaveClass(
          /multiselect--disabled/,
        );
        await expect(page.getByTestId("room-types-save-button")).toBeDisabled();
      });

      await postRoomTypesApiMock.release();

      await test.step("sends the configured room type and selected roles", async () => {
        const expectedRequestBody = {
          ...roomTypeResponse.data,
          server_pool: roomTypeResponse.data.server_pool.id,
          roles: roomTypeResponse.data.roles.map((role) => role.id),
        };
        delete expectedRequestBody.id;
        delete expectedRequestBody.model_name;
        delete expectedRequestBody.description;
        expectedRequestBody.name = "Exam";
        await expect(postRoomTypesApiMock).toHaveReceivedRequest({
          json: expectedRequestBody,
        });
      });

      await test.step("opens the newly created room type", async () => {
        await expect(page).toHaveURL(/\/admin\/room_types\/30$/);
        await expect(page.getByTestId("overlay")).toBeHidden();
      });
    });
  });

  test.describe("save errors", () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/admin/room_types/new");
      await expect(page.locator("#room-type-name")).toBeVisible();
      await page.locator("#restrict").click();
      await expect(page.getByTestId("role-field")).toBeVisible();
    });

    test("422 error shows validation messages", async ({
      page,
      roomTypeValidationErrorsResponse,
      roomTypeErrorFieldMessages,
    }) => {
      await mockApiRequest(page, "POST", "roomTypes", {
        status: 422,
        json: {
          message: "The name field is required. (and 29 more errors)",
          errors: roomTypeValidationErrorsResponse,
        },
      });

      await page.getByTestId("room-types-save-button").click();

      await expectToastAndClose(
        page,
        "The name field is required. (and 29 more errors)",
      );

      for (const [testId, messages] of roomTypeErrorFieldMessages) {
        for (const message of messages) {
          await expect(page.getByTestId(testId)).toContainText(message);
        }
      }
    });

    test("500 error shows an error message", async ({ page }) => {
      await mockApiRequest(page, "POST", "roomTypes", serverError());

      await page.getByTestId("room-types-save-button").click();

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);
    });

    test("500 error clears validation feedback from the earlier 422 response after the next save", async ({
      page,
      roomTypeValidationErrorsResponse,
      roomTypeErrorFieldMessages,
    }) => {
      await mockApiRequest(page, "POST", "roomTypes", {
        status: 422,
        json: {
          message: "The name field is required. (and 29 more errors)",
          errors: roomTypeValidationErrorsResponse,
        },
      });
      await page.getByTestId("room-types-save-button").click();
      await expectToastAndClose(
        page,
        "The name field is required. (and 29 more errors)",
      );
      await expect(page.getByTestId("room-type-name-field")).toContainText(
        "The name field is required.",
      );

      await mockApiRequest(page, "POST", "roomTypes", serverError());
      await page.getByTestId("room-types-save-button").click();
      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);

      for (const [testId, messages] of roomTypeErrorFieldMessages) {
        for (const message of messages) {
          await expect(page.getByTestId(testId)).not.toContainText(message);
        }
      }
    });

    test("401 error redirects to the login page", async ({ page }) => {
      await mockApiRequest(page, "POST", "roomTypes", { status: 401 });

      await page.getByTestId("room-types-save-button").click();

      await expectLoginRedirect(page, "/admin/room_types/new");
    });
  });

  test("shows initial roles loading state", async ({
    page,
    getRolesApiMock,
    rolesResponse,
  }) => {
    getRolesApiMock.respondWith({ json: rolesResponse, hold: true });
    await page.goto("/admin/room_types/new");
    await expect(page.locator("#room-type-name")).toBeVisible();
    const restrictField = page.getByTestId("restrict-field");
    await expect(restrictField).toContainText("admin.room_types.restrict");
    await expect(restrictField.locator("#restrict")).not.toBeChecked();
    await expect(restrictField.locator("#restrict")).toBeEnabled();
    await page.locator("#restrict").click();

    await expect(page.getByTestId("room-types-save-button")).toBeDisabled();
    await expect(page.getByTestId("role-dropdown")).toHaveClass(
      /multiselect--disabled/,
    );

    await getRolesApiMock.release();

    await expect(page.getByTestId("overlay")).toBeHidden();
    await expect(page.getByTestId("room-types-save-button")).toBeEnabled();
    await expect(page.getByTestId("role-dropdown")).not.toHaveClass(
      /multiselect--disabled/,
    );
  });

  test("shows the selected roles and options", async ({ page }) => {
    await page.goto("/admin/room_types/new");
    await page.locator("#restrict").click();

    await expect(page.getByTestId("role-dropdown")).not.toHaveClass(
      /multiselect--disabled/,
    );
    await expect(page.getByTestId("room-types-save-button")).toBeEnabled();

    const content = page.locator(".multiselect__content");
    await expect(content).toBeHidden();
    const roleField = page.getByTestId("role-field");
    await expect(roleField).toBeVisible();
    const dropdown = roleField.getByTestId("role-dropdown");
    await expect(dropdown.locator(".multiselect__tags")).toContainText(
      "admin.roles.select_roles",
    );
    await expect(dropdown.getByTestId("role-chip")).toHaveCount(0);

    await dropdown.locator(".multiselect__tags").click();

    await expect(content).toBeVisible();
    await expectMultiselectOptions(
      content,
      ["Superuser", "Staff", "Students"],
      "admin.roles.no_data",
    );
    await expect(content.locator(".multiselect__option").nth(0)).toContainText(
      "admin.roles.superuser",
    );
  });

  test.describe("load roles errors", () => {
    test.describe("500 error", () => {
      test.beforeEach(async ({ page, getRolesApiMock }) => {
        getRolesApiMock.respondWith(serverError());
        await page.goto("/admin/room_types/new");
        await page.locator("#restrict").click();
        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);
      });

      test("keeps the failed role dropdown disabled until retry succeeds", async ({
        page,
        rolesResponse,
        getRolesApiMock,
      }) => {
        await test.step("keeps the dropdown disabled and allows saving", async () => {
          await expect(page.getByTestId("role-dropdown")).toHaveClass(
            /multiselect--disabled/,
          );
          await expect(page.getByTestId("roles-reload-button")).toBeVisible();
          await expect(
            page.getByTestId("room-types-save-button"),
          ).toBeEnabled();
        });

        await test.step("reloads the roles", async () => {
          getRolesApiMock.respondWith({
            json: rolesResponse,
          });
          await page.getByTestId("roles-reload-button").click();

          await expect(page.getByTestId("role-dropdown")).not.toHaveClass(
            /multiselect--disabled/,
          );
          await expect(
            page.getByTestId("room-types-save-button"),
          ).toBeEnabled();
          await expect(page.getByTestId("roles-reload-button")).toBeHidden();

          await page.getByTestId("role-dropdown").click();
          const content = page.locator(".multiselect__content");
          await expect(content).toBeVisible();
          await expect(content.locator(".multiselect__option")).toHaveCount(5);
        });
      });
    });

    test("500 error while switching pages shows an error", async ({
      page,
      getRolesApiMock,
    }) => {
      await page.goto("/admin/room_types/new");
      await page.locator("#restrict").click();
      await page.getByTestId("role-dropdown").click();
      const content = page.locator(".multiselect__content");
      await expect(content.locator(".multiselect__option")).toHaveCount(5);

      getRolesApiMock.respondWith(serverError());
      await content.getByTestId("next-page-button").click();

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);
      await expect(page.getByTestId("role-dropdown")).toHaveClass(
        /multiselect--disabled/,
      );
      await expect(page.getByTestId("roles-reload-button")).toBeVisible();
      await expect(page.getByTestId("room-types-save-button")).toBeEnabled();
    });

    test("401 error while loading roles redirects to the login page", async ({
      page,
      getRolesApiMock,
    }) => {
      getRolesApiMock.respondWith({ status: 401 });
      await page.goto("/admin/room_types/new");
      await page.locator("#restrict").click();

      await expectLoginRedirect(page, "/admin/room_types/new");
    });

    test("401 error while switching pages redirects to the login page", async ({
      page,
      getRolesApiMock,
    }) => {
      await page.goto("/admin/room_types/new");
      await page.locator("#restrict").click();
      await page.getByTestId("role-dropdown").click();
      const content = page.locator(".multiselect__content");
      await expect(content.locator(".multiselect__option")).toHaveCount(5);

      getRolesApiMock.respondWith({ status: 401 });
      await content.getByTestId("next-page-button").click();

      await expectLoginRedirect(page, "/admin/room_types/new");
    });
  });

  test("shows initial server pools loading state", async ({
    page,
    getServerPoolsApiMock,
    serverPoolsResponse,
  }) => {
    getServerPoolsApiMock.respondWith({
      json: serverPoolsResponse,
      hold: true,
    });
    await page.goto("/admin/room_types/new");

    await getServerPoolsApiMock.waitForRequest();
    await expect(page.getByTestId("overlay")).toBeHidden();
    await expect(page.getByTestId("room-types-save-button")).toBeDisabled();
    await expect(page.getByTestId("server-pool-dropdown")).toHaveClass(
      /multiselect--disabled/,
    );

    await getServerPoolsApiMock.release();

    await expect(page.getByTestId("overlay")).toBeHidden();
    await expect(page.getByTestId("room-types-save-button")).toBeEnabled();
    await expect(page.getByTestId("server-pool-dropdown")).not.toHaveClass(
      /multiselect--disabled/,
    );
  });

  test.describe("load server pools errors", () => {
    test.describe("500 error", () => {
      test.beforeEach(async ({ page, getServerPoolsApiMock }) => {
        getServerPoolsApiMock.respondWith(serverError());
        await page.goto("/admin/room_types/new");
        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);
      });

      test("disables saving after a server pool error until retry succeeds", async ({
        page,
        serverPoolsFirstPageResponse,
        getServerPoolsApiMock,
      }) => {
        await test.step("keeps the dropdown disabled and disables saving", async () => {
          await expect(page.getByTestId("server-pool-dropdown")).toHaveClass(
            /multiselect--disabled/,
          );
          await expect(
            page.getByTestId("server-pools-reload-button"),
          ).toBeVisible();
          await expect(
            page.getByTestId("room-types-save-button"),
          ).toBeDisabled();
        });

        await test.step("reloads the server pools", async () => {
          getServerPoolsApiMock.respondWith({
            json: serverPoolsFirstPageResponse,
          });
          await page.getByTestId("server-pools-reload-button").click();

          const dropdown = page.getByTestId("server-pool-dropdown");
          await expect(dropdown).not.toHaveClass(/multiselect--disabled/);
          await expect(
            page.getByTestId("room-types-save-button"),
          ).toBeEnabled();
          await expect(
            page.getByTestId("server-pools-reload-button"),
          ).toBeHidden();

          await dropdown.click();
          const content = page.locator(".multiselect__content");
          await expect(content).toBeVisible();
          await expect(content.locator(".multiselect__option")).toHaveCount(3);
        });
      });
    });

    test("500 error while switching pages shows an error", async ({
      page,
      serverPoolsFirstPageResponse,
      getServerPoolsApiMock,
    }) => {
      getServerPoolsApiMock.respondWith({
        json: serverPoolsFirstPageResponse,
      });
      await page.goto("/admin/room_types/new");
      await page.getByTestId("server-pool-dropdown").click();
      const content = page.locator(".multiselect__content");
      await expect(content.locator(".multiselect__option")).toHaveCount(3);

      getServerPoolsApiMock.respondWith(serverError());
      await content.getByTestId("next-page-button").click();

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);
      await expect(page.getByTestId("server-pool-dropdown")).toHaveClass(
        /multiselect--disabled/,
      );
      await expect(
        page.getByTestId("server-pools-reload-button"),
      ).toBeVisible();
      await expect(page.getByTestId("room-types-save-button")).toBeDisabled();
    });

    test("401 error while loading server pools redirects to the login page", async ({
      page,
      getServerPoolsApiMock,
    }) => {
      getServerPoolsApiMock.respondWith({ status: 401 });

      await page.goto("/admin/room_types/new");

      await expectLoginRedirect(page, "/admin/room_types/new");
    });

    test("401 error while switching pages redirects to the login page", async ({
      page,
      serverPoolsFirstPageResponse,
      getServerPoolsApiMock,
    }) => {
      getServerPoolsApiMock.respondWith({
        json: serverPoolsFirstPageResponse,
      });
      await page.goto("/admin/room_types/new");
      await page.getByTestId("server-pool-dropdown").click();
      const content = page.locator(".multiselect__content");
      await expect(content).toBeVisible();

      getServerPoolsApiMock.respondWith({ status: 401 });
      await content.getByTestId("next-page-button").click();

      await expectLoginRedirect(page, "/admin/room_types/new");
    });
  });
});
