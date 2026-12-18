import { mergeTests } from "@playwright/test";
import { test as roomControllerTest } from "../support/fixtures/roomController.js";
import { test as roomTypeControllerTest } from "../support/fixtures/roomTypeController.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";

import { expectLoginRedirect } from "../support/authRedirects.js";
import { checkDefaultRoomSettingField } from "../support/room.js";
import {
  mockApiRequest,
  getRequestQuery,
  validationErrors,
  serverError,
} from "../support/api.js";
import { readTestData } from "../support/testData.js";

const test = mergeTests(roomControllerTest, roomTypeControllerTest);

test.use({ authenticated: true });

test.describe("Rooms index create new room", () => {
  test.beforeEach(async ({ currentUserResponse }) => {
    currentUserResponse.data.permissions = ["rooms.create"];
  });

  test("button to create new room hidden", async ({
    page,
    currentUserResponse,
  }) => {
    currentUserResponse.data.permissions = [];

    await page.goto("/rooms");

    // Wait until the rooms are rendered
    await expect(page.getByTestId("room-card")).toHaveCount(3);
    // Room create button is hidden for user that does not have the permission to create rooms
    await expect(page.getByTestId("room-create-button")).toHaveCount(0);
    // Room limit tag does not exist
    await expect(page.getByText("rooms.room_limit")).toHaveCount(0);
  });

  test.describe("create dialog", () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/rooms");
      await expect(page.getByTestId("room-card")).toHaveCount(3);
    });

    test("dialog and room limit hidden initially", async ({ page }) => {
      await expect(page.getByTestId("room-create-button")).toHaveText(
        "rooms.create.title",
      );
      await expect(page.getByTestId("room-create-dialog")).toHaveCount(0);
      await expect(page.getByText("rooms.room_limit")).toHaveCount(0);
    });

    test("opens the creation dialog and loads room types", async ({
      page,
      getRoomTypesApiMock,
    }) => {
      getRoomTypesApiMock.respondWithSettings();
      const loadedBefore = getRoomTypesApiMock.requests.length;

      await page.getByTestId("room-create-button").click();

      const request = await getRoomTypesApiMock.waitForRequest(
        loadedBefore + 1,
      );
      expect(getRequestQuery(request)).toEqual({
        with_room_settings: "1",
        with_features: "1",
        filter: "own",
      });

      const dialog = page.getByTestId("room-create-dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText("rooms.create.title")).toBeVisible();
      await expect(dialog.locator("#room-name")).toHaveValue("");
      // No room type selected
      await expect(dialog.getByTestId("room-type-details")).toHaveCount(0);

      const options = dialog.getByTestId("room-type-select-option");
      await expect(options).toHaveText([
        "Lecture",
        "Meeting",
        "Exam",
        "Seminar",
      ]);
    });

    test("resets the dialog on cancel", async ({ page }) => {
      await page.getByTestId("room-create-button").click();

      const dialog = page.getByTestId("room-create-dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog.getByTestId("room-type-details")).toHaveCount(0);

      await dialog.locator("#room-name").fill("New Room");
      await dialog.getByTestId("room-type-select-option").nth(0).click();
      await expect(dialog.getByTestId("room-type-details")).toBeVisible();

      await page.getByTestId("dialog-cancel-button").click();
      await expect(dialog).toHaveCount(0);

      // Reopen: selected values were reset
      await page.getByTestId("room-create-button").click();
      await expect(dialog).toBeVisible();
      await expect(dialog.locator("#room-name")).toHaveValue("");
      await expect(dialog.getByTestId("room-type-select-option")).toHaveCount(
        4,
      );
      await expect(dialog.getByTestId("room-type-details")).toHaveCount(0);
    });
  });

  test.describe("room type details and default settings", () => {
    test("shows selected room type details and expands its default settings", async ({
      page,
      getRoomTypesApiMock,
    }) => {
      getRoomTypesApiMock.respondWithSettings();
      await page.goto("/rooms");
      await expect(page.getByTestId("room-card")).toHaveCount(3);
      await page.getByTestId("room-create-button").click();
      await page
        .getByTestId("room-create-dialog")
        .getByTestId("room-type-select-option")
        .nth(1)
        .click();

      await test.step("show details of the selected room type", async () => {
        const details = page.getByTestId("room-type-details");
        await expect(details).toBeVisible();
        await expect(
          details.getByText("admin.room_types.missing_description"),
        ).toBeVisible();
        // Default room settings exist but are hidden
        await expect(
          details.getByText("rooms.settings.general.title"),
        ).toHaveCount(1);
        await expect(
          details.getByText("rooms.settings.general.title"),
        ).toBeHidden();
      });

      await test.step("show default room settings of the selected room type", async () => {
        const details = page.getByTestId("room-type-details");
        const showSettings = details.getByTestId(
          "show-default-settings-button",
        );
        await expect(showSettings).toHaveText(
          "admin.room_types.default_room_settings.title",
        );
        await showSettings.click();
        await expect(
          details.getByText("rooms.settings.general.title"),
        ).toBeVisible();

        const settings = [
          // [field, label, value, enforced, isInfo]
          ["has_access_code", "general.has_access_code", true, false, false],
          ["allow_guests", "general.allow_guests", true, true, false],
          [
            "everyone_can_start",
            "video_conference.everyone_can_start",
            false,
            false,
            false,
          ],
          [
            "mute_on_start",
            "video_conference.mute_on_start",
            true,
            true,
            false,
          ],
          [
            "lobby",
            "video_conference.lobby.title",
            "rooms.settings.video_conference.lobby.only_for_guests_enabled",
            true,
            true,
          ],
          [
            "record_attendance",
            "recordings.record_attendance",
            false,
            false,
            false,
          ],
          ["record", "recordings.record_video_conference", false, false, false],
          [
            "auto_start_recording",
            "recordings.auto_start_recording",
            false,
            false,
            false,
          ],
          [
            "lock_settings_disable_cam",
            "restrictions.lock_settings_disable_cam",
            false,
            false,
            false,
          ],
          [
            "webcams_only_for_moderator",
            "restrictions.webcams_only_for_moderator",
            true,
            false,
            false,
          ],
          [
            "lock_settings_disable_mic",
            "restrictions.lock_settings_disable_mic",
            false,
            true,
            false,
          ],
          [
            "lock_settings_disable_public_chat",
            "restrictions.lock_settings_disable_public_chat",
            true,
            false,
            false,
          ],
          [
            "lock_settings_disable_private_chat",
            "restrictions.lock_settings_disable_private_chat",
            false,
            false,
            false,
          ],
          [
            "lock_settings_disable_note",
            "restrictions.lock_settings_disable_note",
            true,
            true,
            false,
          ],
          [
            "lock_settings_hide_user_list",
            "restrictions.lock_settings_hide_user_list",
            true,
            false,
            false,
          ],
          [
            "allow_membership",
            "participants.allow_membership",
            false,
            true,
            false,
          ],
          [
            "default_role",
            "participants.default_role.title",
            "rooms.roles.participant",
            false,
            true,
          ],
          [
            "visibility",
            "advanced.visibility.title",
            "rooms.settings.advanced.visibility.public",
            false,
            true,
          ],
        ];

        for (const [field, label, value, enforced, isInfo] of settings) {
          await expect(
            details.getByTestId(`room-type-${field}-setting`),
          ).toContainText(`rooms.settings.${label}`);
          await checkDefaultRoomSettingField(
            page,
            field,
            value,
            enforced,
            isInfo,
          );
        }

        // Section titles
        for (const title of [
          "video_conference",
          "recordings",
          "participants",
          "advanced",
        ]) {
          await expect(
            details.getByText(`rooms.settings.${title}.title`),
          ).toBeVisible();
        }
      });
    });

    test("hides recording settings in room type details when recordings are disabled", async ({
      page,
      configResponse,
      getRoomTypesApiMock,
    }) => {
      configResponse.data.recording.enabled = false;
      getRoomTypesApiMock.respondWithSettings();

      await page.goto("/rooms");
      await expect(page.getByTestId("room-card")).toHaveCount(3);
      await page.getByTestId("room-create-button").click();
      const dialog = page.getByTestId("room-create-dialog");
      await dialog.getByTestId("room-type-select-option").nth(1).click();
      await expect(dialog.getByTestId("room-type-details")).toBeVisible();

      await page.getByTestId("show-default-settings-button").click();

      await expect(
        page.getByTestId("room-type-record_attendance-setting"),
      ).toBeVisible();
      await expect(page.getByTestId("room-type-record-setting")).toHaveCount(0);
      await expect(
        page.getByTestId("room-type-auto_start_recording-setting"),
      ).toHaveCount(0);
    });
  });

  test.describe("room type features", () => {
    test.beforeEach(async ({ getRoomTypesApiMock }) => {
      getRoomTypesApiMock.respondWithSettings();
      getRoomTypesApiMock.json.data[0].features.streaming.enabled = true;
    });

    test("features enabled", async ({ page, configResponse }) => {
      configResponse.data.streaming.enabled = true;
      configResponse.data.general.hide_disabled_features = true;

      await page.goto("/rooms");
      await expect(page.getByTestId("room-card")).toHaveCount(3);
      await page.getByTestId("room-create-button").click();
      const dialog = page.getByTestId("room-create-dialog");
      await expect(dialog.getByTestId("room-type-details")).toHaveCount(0);
      await dialog.getByTestId("room-type-select-option").nth(0).click();
      await expect(dialog.getByTestId("room-type-details")).toBeVisible();

      // Streaming is enabled for the room type
      const features = dialog.getByTestId("room-type-features");
      await expect(features).toBeVisible();
      await expect(features).toContainText("rooms.room_types.features.title");
      await expect(
        dialog.getByTestId("room-type-feature-streaming"),
      ).toHaveClass(/p-tag-success/);

      // Streaming is disabled for the other room type
      await dialog.getByTestId("room-type-select-option").nth(1).click();
      await expect(features).toBeVisible();
      await expect(features).toContainText("rooms.room_types.features.title");
      await expect(
        dialog.getByTestId("room-type-feature-streaming"),
      ).toHaveClass(/p-tag-secondary/);
    });

    test("features hidden if disabled", async ({ page, configResponse }) => {
      configResponse.data.streaming.enabled = false;
      configResponse.data.general.hide_disabled_features = true;

      await page.goto("/rooms");
      await expect(page.getByTestId("room-card")).toHaveCount(3);
      await page.getByTestId("room-create-button").click();
      const dialog = page.getByTestId("room-create-dialog");
      await expect(dialog.getByTestId("room-type-details")).toHaveCount(0);
      await dialog.getByTestId("room-type-select-option").nth(0).click();
      await expect(dialog.getByTestId("room-type-details")).toBeVisible();

      await expect(dialog.getByTestId("room-type-features")).toHaveCount(0);
    });

    test("disabled features shown if configured", async ({
      page,
      configResponse,
    }) => {
      configResponse.data.streaming.enabled = false;
      configResponse.data.general.hide_disabled_features = false;

      await page.goto("/rooms");
      await expect(page.getByTestId("room-card")).toHaveCount(3);
      await page.getByTestId("room-create-button").click();
      const dialog = page.getByTestId("room-create-dialog");
      await expect(dialog.getByTestId("room-type-details")).toHaveCount(0);
      await dialog.getByTestId("room-type-select-option").nth(0).click();
      await expect(dialog.getByTestId("room-type-details")).toBeVisible();

      const features = dialog.getByTestId("room-type-features");
      await expect(features).toBeVisible();
      await expect(features).toContainText("rooms.room_types.features.title");
      await expect(
        dialog.getByTestId("room-type-feature-streaming"),
      ).toHaveClass(/p-tag-secondary/);
    });
  });

  test.describe("create room", () => {
    test.beforeEach(async ({ page, getRoomTypesApiMock }) => {
      getRoomTypesApiMock.respondWithSettings();
      await page.goto("/rooms");
      await expect(page.getByTestId("room-card")).toHaveCount(3);
      await page.getByTestId("room-create-button").click();
    });

    test("loading state while creating and redirect to the room", async ({
      page,
    }) => {
      const postRoomsApiMock = await mockApiRequest(page, "POST", "rooms", {
        status: 201,
        json: {
          data: {
            id: "abc-def-123",
            owner: { id: 1, name: "John Doe" },
            type: { id: 2, name: "Meeting", color: "#4a5c66" },
          },
        },
        hold: true,
      });

      const dialog = page.getByTestId("room-create-dialog");
      await dialog.locator("#room-name").fill("New Room");
      await dialog.getByTestId("room-type-select-option").nth(1).click();
      await dialog.getByTestId("dialog-save-button").click();

      await test.step("checks the dialog while the room is creating", async () => {
        await expect(dialog.locator("#room-name")).toBeDisabled();
        await expect(dialog.locator(".p-listbox-list")).toHaveAttribute(
          "aria-disabled",
          "true",
        );
        await expect(dialog.getByTestId("dialog-save-button")).toBeDisabled();
      });

      await postRoomsApiMock.release();

      const request = await postRoomsApiMock.waitForRequest();
      expect(request.postDataJSON()).toEqual({
        name: "New Room",
        room_type: 2,
      });

      await expect(page).toHaveURL((url) =>
        url.href.includes("/rooms/abc-def-123"),
      );
    });

    test("422 error replaces validation feedback without reloading room types", async ({
      page,
      getRoomTypesApiMock,
    }) => {
      getRoomTypesApiMock.json = readTestData("roomTypes.json");
      const invalidType = structuredClone(getRoomTypesApiMock.json.data[0]);
      invalidType.id = 999;
      invalidType.name = "Invalid Type";
      getRoomTypesApiMock.json.data.unshift(invalidType);
      // Reload the page so that the dialog requests the room types with the invalid type
      await page.reload();
      await expect(page.getByTestId("room-card")).toHaveCount(3);
      await page.getByTestId("room-create-button").click();
      const dialog = page.getByTestId("room-create-dialog");
      await expect(dialog.getByTestId("room-type-select-option")).toHaveCount(
        5,
      );
      const roomTypesCount = getRoomTypesApiMock.requests.length;

      // Create new room without room type
      await mockApiRequest(
        page,
        "POST",
        "rooms",
        validationErrors(
          { room_type: ["The Room type field is required."] },
          "The Room type field is required.",
        ),
      );
      await dialog.locator("#room-name").fill("New Room");
      await dialog.getByTestId("dialog-save-button").click();

      await expect(dialog).toContainText("The Room type field is required.");
      // Room types are not reloaded on form errors
      expect(getRoomTypesApiMock.requests).toHaveLength(roomTypesCount);

      // Create new room with invalid room type
      await mockApiRequest(
        page,
        "POST",
        "rooms",
        validationErrors(
          { room_type: ["The selected Room type is invalid."] },
          "The selected Room type is invalid.",
        ),
      );
      await dialog.getByTestId("room-type-select-option").nth(0).click();
      await expect(
        dialog.locator('[data-test="room-type-details"] > h3'),
      ).toContainText("Invalid Type");
      // The reloaded list has no invalid type anymore
      getRoomTypesApiMock.json = readTestData("roomTypes.json");
      await dialog.getByTestId("dialog-save-button").click();

      // New error is shown, old error is gone
      await expect(dialog).toContainText("The selected Room type is invalid.");
      await expect(dialog).not.toContainText(
        "The Room type field is required.",
      );
      // Room types are reloaded and the selection is reset
      await getRoomTypesApiMock.waitForRequest(roomTypesCount + 1);
      await expect(dialog.getByTestId("room-type-select-option")).toHaveCount(
        4,
      );
      await expect(dialog.getByTestId("room-type-details")).toHaveCount(0);
    });

    test("422 error replaces previous room-name feedback", async ({ page }) => {
      const dialog = page.getByTestId("room-create-dialog");

      await mockApiRequest(
        page,
        "POST",
        "rooms",
        validationErrors(
          { room_type: ["The selected Room type is invalid."] },
          "The selected Room type is invalid.",
        ),
      );
      await dialog.locator("#room-name").fill("New Room");
      await dialog.getByTestId("room-type-select-option").nth(0).click();
      await dialog.getByTestId("dialog-save-button").click();
      await expect(dialog).toContainText("The selected Room type is invalid.");

      await mockApiRequest(
        page,
        "POST",
        "rooms",
        validationErrors(
          { name: ["The Name field is required."] },
          "The Name field is required.",
        ),
      );
      await dialog.locator("#room-name").clear();
      await dialog.getByTestId("room-type-select-option").nth(0).click();
      await dialog.getByTestId("dialog-save-button").click();

      await expect(dialog).toContainText("The Name field is required.");
      await expect(dialog).not.toContainText(
        "The selected Room type is invalid.",
      );
    });

    test("500 error shows a toast and keeps the room form open after the earlier 422 response", async ({
      page,
    }) => {
      const dialog = page.getByTestId("room-create-dialog");

      // Previous 422 error is hidden by the next request
      await mockApiRequest(
        page,
        "POST",
        "rooms",
        validationErrors(
          { name: ["The Name field is required."] },
          "The Name field is required.",
        ),
      );
      await dialog.getByTestId("room-type-select-option").nth(0).click();
      await dialog.getByTestId("dialog-save-button").click();
      await expect(dialog).toContainText("The Name field is required.");

      await mockApiRequest(page, "POST", "rooms", serverError());
      await dialog.locator("#room-name").fill("New Room");
      await dialog.getByTestId("dialog-save-button").click();

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);
      await expect(dialog).toBeVisible();
      await expect(dialog).not.toContainText("The Name field is required.");
    });

    test("403 error closes the dialog and removes the create button", async ({
      page,
      currentUserResponse,
    }) => {
      const dialog = page.getByTestId("room-create-dialog");
      await mockApiRequest(page, "POST", "rooms", { status: 403 });
      currentUserResponse.data.permissions = [];

      await dialog.getByTestId("dialog-save-button").click();

      await expect(dialog).toHaveCount(0);
      await expect(page.getByTestId("room-create-button")).toHaveCount(0);
      await expectToastAndClose(page, "rooms.flash.no_new_room");
    });

    test("401 error redirects to login", async ({ page }) => {
      const dialog = page.getByTestId("room-create-dialog");
      await mockApiRequest(page, "POST", "rooms", { status: 401 });

      await dialog.locator("#room-name").fill("New Room");
      await dialog.getByTestId("room-type-select-option").nth(0).click();
      await dialog.getByTestId("dialog-save-button").click();

      await expectLoginRedirect(page, "/rooms");
    });
  });

  test.describe("room limit", () => {
    test.beforeEach(async ({ currentUserResponse, roomsResponse }) => {
      currentUserResponse.data.room_limit = 1;
      roomsResponse.data = [];
      roomsResponse.meta.total = 0;
      roomsResponse.meta.total_no_filter = 0;
      roomsResponse.meta.total_own = 0;
    });

    test("limit reached when visiting", async ({ page, roomsResponse }) => {
      // The user already has a room
      roomsResponse.meta.total_own = 1;
      await page.goto("/rooms");

      await expect(
        page.getByText('rooms.room_limit_{"has":1,"max":1}'),
      ).toBeVisible();
      await expect(page.getByTestId("room-create-button")).toBeDisabled();
    });

    test("room limit is shown", async ({ page }) => {
      await page.goto("/rooms");

      await expect(
        page.getByText('rooms.room_limit_{"has":0,"max":1}'),
      ).toBeVisible();
      await expect(page.getByTestId("room-create-button")).toBeEnabled();
    });

    test.describe("limit reached on creation", () => {
      test.beforeEach(async ({ page, getRoomsApiMock }) => {
        await mockApiRequest(page, "POST", "rooms", {
          status: 463,
          json: { message: "Test" },
        });
        await page.goto("/rooms");
        await expect(
          page.getByText('rooms.room_limit_{"has":0,"max":1}'),
        ).toBeVisible();

        await page.getByTestId("room-create-button").click();
        const dialog = page.getByTestId("room-create-dialog");
        await dialog.locator("#room-name").fill("New Room");
        await dialog.getByTestId("room-type-select-option").nth(0).click();

        getRoomsApiMock.respondWithPage({
          currentPage: 1,
          lastPage: 3,
          meta: { total_own: 1 },
        });

        await dialog.getByTestId("dialog-save-button").click();

        await expect(dialog).toHaveCount(0);
        await expectToastAndClose(page, "Test");
        await expect(
          page.getByText('rooms.room_limit_{"has":1,"max":1}'),
        ).toBeVisible();
      });

      test("disables room creation when the updated limit is reached", async ({
        page,
      }) => {
        await expect(page.getByTestId("room-create-button")).toBeDisabled();
      });

      test("keeps the room limit on the next page", async ({
        page,
        getRoomsApiMock,
      }) => {
        getRoomsApiMock.respondWithPage({
          currentPage: 2,
          lastPage: 3,
          meta: { total_own: 1 },
        });

        // two paginator components (first one for small devices, second one for larger devices)
        await page.getByTestId("paginator-next-button").nth(1).click();

        await expect(page.getByTestId("room-card")).toContainText(
          "Meeting Two",
        );
        await expect(page.getByTestId("room-create-button")).toBeDisabled();
        await expect(
          page.getByText('rooms.room_limit_{"has":1,"max":1}'),
        ).toBeVisible();
      });

      test("limit is independent of the search query", async ({
        page,
        roomsResponse,
      }) => {
        roomsResponse.data = [];
        roomsResponse.meta.total = 0;
        roomsResponse.meta.total_no_filter = 0;

        const search = page.getByTestId("room-search").locator("input");
        await search.fill("Test");
        await search.press("Enter");

        await expect(page.getByTestId("room-card")).toHaveCount(0);
        await expect(page.getByTestId("room-create-button")).toBeDisabled();
        await expect(
          page.getByText('rooms.room_limit_{"has":1,"max":1}'),
        ).toBeVisible();
      });
    });
  });

  test.describe("room type list load errors", () => {
    test("disables the dialog while room types load", async ({
      page,
      getRoomTypesApiMock,
    }) => {
      await page.goto("/rooms");
      await expect(page.getByTestId("room-card")).toHaveCount(3);

      getRoomTypesApiMock.respondWith({
        json: readTestData("roomTypesWithSettings.json"),
        hold: true,
      });

      await page.getByTestId("room-create-button").click();

      // Loading
      const dialog = page.getByTestId("room-create-dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText("rooms.create.title");
      await expect(dialog.getByTestId("overlay")).toBeVisible();
      await expect(dialog.getByTestId("dialog-cancel-button")).toBeDisabled();
      await expect(dialog.getByTestId("dialog-save-button")).toBeDisabled();

      await getRoomTypesApiMock.release();
      await expect(dialog.getByTestId("overlay")).toBeHidden();
      await expect(dialog.getByTestId("dialog-cancel-button")).toBeEnabled();
      await expect(dialog.getByTestId("dialog-save-button")).toBeEnabled();
      await expect(dialog.locator("#room-name")).toBeEnabled();
      await expect(dialog.getByTestId("room-type-select-option")).toHaveCount(
        4,
      );
    });

    test("500 error shows a toast and recovers after reload", async ({
      page,
      getRoomTypesApiMock,
    }) => {
      await page.goto("/rooms");
      await expect(page.getByTestId("room-card")).toHaveCount(3);
      const getRoomTypesRequestsAfterChange =
        getRoomTypesApiMock.respondWith(serverError());
      await page.getByTestId("room-create-button").click();
      await getRoomTypesRequestsAfterChange.waitForRequest();
      const dialog = page.getByTestId("room-create-dialog");

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);

      // Dialog after the error
      await expect(dialog).toBeVisible();
      await expect(dialog.locator("#room-name")).toBeEnabled();
      await expect(dialog.getByTestId("overlay")).toHaveCount(0);
      await expect(dialog.getByTestId("dialog-cancel-button")).toBeEnabled();
      await expect(dialog.getByTestId("dialog-save-button")).toBeDisabled();

      // Reload with valid room types
      getRoomTypesApiMock.respondWith({
        json: readTestData("roomTypesWithSettings.json"),
      });
      await dialog.getByTestId("reload-room-types-button").click();

      await expect(dialog.getByTestId("room-type-select-option")).toHaveText([
        "Lecture",
        "Meeting",
        "Exam",
        "Seminar",
      ]);
    });

    test("401 error redirects to login", async ({
      page,
      getRoomTypesApiMock,
    }) => {
      await page.goto("/rooms");
      await expect(page.getByTestId("room-card")).toHaveCount(3);

      getRoomTypesApiMock.respondWith({ status: 401 });
      await page.getByTestId("room-create-button").click();

      await expectLoginRedirect(page, "/rooms");
    });
  });
});
