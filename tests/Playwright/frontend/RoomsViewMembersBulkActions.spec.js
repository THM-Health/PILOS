import { test as roomTypeControllerTest } from "../support/fixtures/roomTypeController.js";
import { mergeTests } from "@playwright/test";
import { test as participantNameCheckTest } from "../support/fixtures/participantNameCheck.js";
import { test as roomControllerTest } from "../support/fixtures/roomController.js";
import { test as roomFileControllerTest } from "../support/fixtures/roomFileController.js";
import { test as roomMemberControllerTest } from "../support/fixtures/roomMemberController.js";
import { test as roomPersonalizedLinkControllerTest } from "../support/fixtures/roomPersonalizedLinkController.js";
import { test as browserApisTest } from "../support/fixtures/browserApis.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";
import {
  mockApiRequest,
  validationErrors,
  serverError,
  modelNotFound,
} from "../support/api.js";

import { checkRoomAuthErrors } from "../support/room.js";

const test = mergeTests(
  roomControllerTest,
  participantNameCheckTest,
  roomFileControllerTest,
  roomMemberControllerTest,
  roomPersonalizedLinkControllerTest,
  roomTypeControllerTest,
  browserApisTest,
);
test.use({ roomFilesFixtureName: "roomFilesNoDetails.json" });

test.use({ authenticated: true });

test.describe("Rooms view members bulk actions", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/rooms/abc-def-123#tab=members");
    await expect(page.getByTestId("room-member-item")).toHaveCount(3);
  });

  test.describe("bulk edit", () => {
    test("hides the edit button and dialog if no member is selected", async ({
      page,
    }) => {
      await expect(
        page.getByTestId("room-members-bulk-edit-button"),
      ).toHaveCount(0);
      await expect(
        page.getByTestId("room-members-bulk-edit-dialog"),
      ).toHaveCount(0);
    });

    test("selects and unselects members", async ({ page }) => {
      const items = page.getByTestId("room-member-item");

      for (const item of [items.nth(0), items.nth(1), items.nth(2)]) {
        await expect(item.locator("input")).not.toBeChecked();
      }

      await items.nth(0).locator("input").click();
      await items.nth(1).locator("input").click();

      await expect(items.nth(0).locator("input")).toBeChecked();
      await expect(items.nth(1).locator("input")).toBeChecked();
      await expect(items.nth(2).locator("input")).not.toBeChecked();

      await expect(items.nth(0)).toContainText("rooms.roles.participant");
      await expect(items.nth(1)).toContainText("rooms.roles.moderator");
      await expect(items.nth(2)).toContainText("rooms.roles.co_owner");

      await items.nth(1).locator("input").click();
      await expect(items.nth(0).locator("input")).toBeChecked();
      await expect(items.nth(1).locator("input")).not.toBeChecked();
    });

    test("opens the dialog with the roles for the selected members", async ({
      page,
    }) => {
      await page
        .getByTestId("room-member-item")
        .nth(0)
        .locator("input")
        .click();

      const dialog = page.getByTestId("room-members-bulk-edit-dialog");
      await expect(dialog).toHaveCount(0);
      await page.getByTestId("room-members-bulk-edit-button").click();

      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(
        'rooms.members.modals.edit.title_bulk_{"count":1,"n":1}',
      );

      for (const [group, role, id, value] of [
        ["participant", "participant", "participant", "1"],
        ["moderator", "moderator", "moderator", "2"],
        ["co-owner", "co_owner", "co_owner", "3"],
      ]) {
        const roleGroup = dialog.getByTestId(`${group}-role-group`);
        await expect(roleGroup).toContainText(`rooms.roles.${role}`);
        await expect(roleGroup.locator(`#${id}-role`)).not.toBeChecked();
        await expect(roleGroup.locator(`#${id}-role`)).toHaveValue(value);
      }
    });

    test("changes the role of one member", async ({
      page,
      roomMembersResponse,
    }) => {
      const items = page.getByTestId("room-member-item");
      await items.nth(0).locator("input").click();
      await page.getByTestId("room-members-bulk-edit-button").click();

      const dialog = page.getByTestId("room-members-bulk-edit-dialog");
      await dialog.locator("#moderator-role").click();

      const putRoomMemberBulkApiMock = await mockApiRequest(
        page,
        "PUT",
        "rooms/abc-def-123/member/bulk",
        { status: 204, hold: true },
      );
      roomMembersResponse.data[0].role = 2;

      await dialog.getByTestId("dialog-save-button").click();

      // Loading state
      await test.step("disables role selection and saving while updating members", async () => {
        await expect(dialog.locator("#participant-role")).toBeDisabled();
        await expect(dialog.locator("#moderator-role")).toBeDisabled();
        await expect(dialog.locator("#co_owner-role")).toBeDisabled();
        await expect(dialog.getByTestId("dialog-save-button")).toBeDisabled();
        await expect(dialog.getByTestId("dialog-cancel-button")).toBeDisabled();
      });

      await expect(dialog.getByTestId("dialog-save-button")).toHaveText(
        "app.save",
      );
      await expect(dialog.getByTestId("dialog-cancel-button")).toHaveText(
        "app.cancel",
      );

      await putRoomMemberBulkApiMock.release();

      await expect(putRoomMemberBulkApiMock).toHaveReceivedRequest({
        json: {
          role: 2,
          users: [5],
        },
      });

      // Dialog is closed, selection is reset and the new roles are shown
      await expect(dialog).toHaveCount(0);
      await expect(
        page.getByTestId("room-members-bulk-edit-button"),
      ).toHaveCount(0);
      await expect(items.nth(0).locator("input")).not.toBeChecked();
      await expect(items.nth(0)).toContainText("rooms.roles.moderator");
      await expect(items.nth(1)).toContainText("rooms.roles.moderator");
      await expect(items.nth(2)).toContainText("rooms.roles.co_owner");
    });

    test("changes the role of all members", async ({
      page,
      roomMembersResponse,
    }) => {
      const items = page.getByTestId("room-member-item");
      await page.getByTestId("room-members-select-all-checkbox").click();

      for (const index of [0, 1, 2]) {
        await expect(items.nth(index).locator("input")).toBeChecked();
      }

      await page.getByTestId("room-members-bulk-edit-button").click();

      const dialog = page.getByTestId("room-members-bulk-edit-dialog");
      await expect(dialog).toContainText(
        'rooms.members.modals.edit.title_bulk_{"count":3,"n":3}',
      );
      await dialog.locator("#participant-role").click();

      const putRoomMemberBulkApiMock = await mockApiRequest(
        page,
        "PUT",
        "rooms/abc-def-123/member/bulk",
        { status: 204 },
      );
      for (const member of roomMembersResponse.data) {
        member.role = 1;
      }

      await dialog.getByTestId("dialog-save-button").click();

      await expect(putRoomMemberBulkApiMock).toHaveReceivedRequest({
        json: {
          role: 1,
          users: [5, 6, 7],
        },
      });

      await expect(dialog).toHaveCount(0);
      await expect(
        page.getByTestId("room-members-bulk-edit-button"),
      ).toHaveCount(0);

      for (const index of [0, 1, 2]) {
        await expect(items.nth(index)).toContainText("rooms.roles.participant");
        await expect(items.nth(index).locator("input")).not.toBeChecked();
      }
    });

    test.describe("errors", () => {
      test.beforeEach(async ({ page }) => {
        await page.getByTestId("room-members-select-all-checkbox").click();
        await page.getByTestId("room-members-bulk-edit-button").click();
        await expect(
          page.getByTestId("room-members-bulk-edit-dialog"),
        ).toBeVisible();
      });

      test("422 error reports an invalid selection and keeps it after closing the dialog", async ({
        page,
      }) => {
        const dialog = page.getByTestId("room-members-bulk-edit-dialog");
        await mockApiRequest(
          page,
          "PUT",
          "rooms/abc-def-123/member/bulk",
          validationErrors(
            { role: ["The Role field is required."] },
            "The Role field is required.",
          ),
        );

        await dialog.getByTestId("dialog-save-button").click();
        await expect(dialog).toContainText("The Role field is required.");

        await dialog.getByTestId("dialog-cancel-button").click();
        await expect(dialog).toHaveCount(0);

        await expect(
          page.getByTestId("room-members-select-all-checkbox").locator("input"),
        ).toBeChecked();
        for (const index of [0, 1, 2]) {
          await expect(
            page.getByTestId("room-member-item").nth(index).locator("input"),
          ).toBeChecked();
        }

        await test.step("clears the validation error when reopening the dialog", async () => {
          await page.getByTestId("room-members-bulk-edit-button").click();
          await expect(dialog).toBeVisible();
          await expect(dialog).not.toContainText("The Role field is required.");
        });
      });

      test("422 error rejects non-member users", async ({ page }) => {
        const dialog = page.getByTestId("room-members-bulk-edit-dialog");
        await dialog.locator("#moderator-role").click();
        await mockApiRequest(
          page,
          "PUT",
          "rooms/abc-def-123/member/bulk",
          validationErrors(
            {
              "users.0": ["The user 'Laura Rivera' isn't a member."],
            },
            "The user 'Laura Rivera' isn't a member.",
          ),
        );

        await dialog.getByTestId("dialog-save-button").click();

        await expect(dialog).toBeVisible();
        await expect(dialog).toContainText(
          "The user 'Laura Rivera' isn't a member.",
        );
      });

      test("500 error keeps the selection after the dialog closes and clears validation feedback from the earlier 422 response", async ({
        page,
      }) => {
        const dialog = page.getByTestId("room-members-bulk-edit-dialog");
        await dialog.locator("#moderator-role").click();
        await mockApiRequest(
          page,
          "PUT",
          "rooms/abc-def-123/member/bulk",
          validationErrors(
            {
              "users.0": ["The user 'Laura Rivera' isn't a member."],
            },
            "The user 'Laura Rivera' isn't a member.",
          ),
        );
        await dialog.getByTestId("dialog-save-button").click();
        await expect(dialog).toContainText(
          "The user 'Laura Rivera' isn't a member.",
        );

        await mockApiRequest(
          page,
          "PUT",
          "rooms/abc-def-123/member/bulk",
          serverError(),
        );
        await dialog.getByTestId("dialog-save-button").click();

        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);
        await expect(dialog).toBeVisible();
        await expect(dialog).not.toContainText(
          "The user 'Laura Rivera' isn't a member.",
        );

        await dialog.getByTestId("dialog-cancel-button").click();
        await expect(dialog).toHaveCount(0);

        await expect(
          page.getByTestId("room-members-select-all-checkbox").locator("input"),
        ).toBeChecked();
        for (const index of [0, 1, 2]) {
          await expect(
            page.getByTestId("room-member-item").nth(index).locator("input"),
          ).toBeChecked();
        }
      });
    });

    test("401 error redirects to login", async ({
      page,
      getRoomApiMock,
      getRoomFilesApiMock,
      postParticipantNameCheckApiMock,
    }) => {
      await checkRoomAuthErrors(page, {
        getRoomApiMock,
        getRoomFilesApiMock,
        postParticipantNameCheckApiMock,
        requestApiMock: await mockApiRequest(
          page,
          "PUT",
          "rooms/abc-def-123/member/bulk",
          { status: 401 },
        ),
        roomTabName: "members",
        triggerRequestActions: async (page) => {
          await page
            .getByTestId("room-members-select-all-checkbox")
            .locator("input")
            .click();
          await page.getByTestId("room-members-bulk-edit-button").click();
          await expect(
            page.getByTestId("room-members-bulk-edit-dialog"),
          ).toBeVisible();
          await page.getByTestId("dialog-save-button").click();
        },
      });
    });

    test("404 error redirects to the room index", async ({ page }) => {
      await mockApiRequest(
        page,
        "PUT",
        "rooms/abc-def-123/member/bulk",
        modelNotFound("room", ["abc-def-123"]),
      );

      await page.getByTestId("room-members-select-all-checkbox").click();
      await page.getByTestId("room-members-bulk-edit-button").click();
      await expect(
        page.getByTestId("room-members-bulk-edit-dialog"),
      ).toBeVisible();
      await page.getByTestId("dialog-save-button").click();

      await expect(page).toHaveURL((url) => url.pathname === "/rooms");
      await expectToastAndClose(page, [
        'app.flash.model_not_found.title_{"model":"app.model.room"}',
        'app.flash.model_not_found.details_{"ids":"abc-def-123"}',
      ]);
    });
  });

  test.describe("bulk delete", () => {
    test("hides the delete button and dialog if no member is selected", async ({
      page,
    }) => {
      await expect(
        page.getByTestId("room-members-bulk-delete-button"),
      ).toHaveCount(0);
      await expect(
        page.getByTestId("room-members-bulk-delete-dialog"),
      ).toHaveCount(0);
    });

    test("opens the dialog for one selected member", async ({ page }) => {
      const items = page.getByTestId("room-member-item");
      await expect(items.nth(0).locator("input")).not.toBeChecked();
      await items.nth(0).locator("input").click();

      await expect(items.nth(0).locator("input")).toBeChecked();
      await expect(items.nth(1).locator("input")).not.toBeChecked();
      await expect(items.nth(2).locator("input")).not.toBeChecked();

      const dialog = page.getByTestId("room-members-bulk-delete-dialog");
      await expect(dialog).toHaveCount(0);
      await page.getByTestId("room-members-bulk-delete-button").click();

      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(
        'rooms.members.modals.remove.title_bulk_{"count":1,"n":1}',
      );
      await expect(dialog).toContainText(
        'rooms.members.modals.remove.confirm_bulk_{"count":1,"n":1}',
      );
    });

    test("deletes one member", async ({ page, roomMembersResponse }) => {
      await page
        .getByTestId("room-member-item")
        .nth(0)
        .locator("input")
        .click();
      await page.getByTestId("room-members-bulk-delete-button").click();

      const dialog = page.getByTestId("room-members-bulk-delete-dialog");
      await expect(dialog).toBeVisible();

      const deleteRoomMemberBulkApiMock = await mockApiRequest(
        page,
        "DELETE",
        "rooms/abc-def-123/member/bulk",
        { status: 204, hold: true },
      );
      roomMembersResponse.data = roomMembersResponse.data.slice(1, 3);
      roomMembersResponse.meta.total = 2;
      roomMembersResponse.meta.total_no_filter = 2;

      await expect(dialog.getByTestId("dialog-continue-button")).toHaveText(
        "app.yes",
      );
      await expect(dialog.getByTestId("dialog-cancel-button")).toHaveText(
        "app.no",
      );
      await dialog.getByTestId("dialog-continue-button").click();

      // Loading state
      await test.step("disables the confirmation buttons while deleting members", async () => {
        await expect(dialog.getByTestId("dialog-cancel-button")).toBeDisabled();
        await expect(
          dialog.getByTestId("dialog-continue-button"),
        ).toBeDisabled();
      });

      await deleteRoomMemberBulkApiMock.release();

      await expect(deleteRoomMemberBulkApiMock).toHaveReceivedRequest({
        json: {
          users: [5],
        },
      });

      await expect(dialog).toHaveCount(0);
      await expect(
        page.getByTestId("room-members-bulk-delete-button"),
      ).toHaveCount(0);
      await expect(page.getByTestId("room-member-item")).toHaveCount(2);
    });

    test("deletes several members", async ({ page, roomMembersResponse }) => {
      // Only two members left
      roomMembersResponse.data = roomMembersResponse.data.slice(1, 3);
      roomMembersResponse.meta.total = 2;
      roomMembersResponse.meta.total_no_filter = 2;
      await page.getByTestId("room-members-reload-button").click();

      const items = page.getByTestId("room-member-item");
      await expect(items).toHaveCount(2);

      await items.nth(0).locator("input").click();
      await items.nth(1).locator("input").click();
      await expect(
        page.getByTestId("room-members-select-all-checkbox").locator("input"),
      ).toBeChecked();

      const dialog = page.getByTestId("room-members-bulk-delete-dialog");
      await expect(dialog).toHaveCount(0);
      await page.getByTestId("room-members-bulk-delete-button").click();

      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(
        'rooms.members.modals.remove.title_bulk_{"count":2,"n":2}',
      );
      await expect(dialog).toContainText(
        'rooms.members.modals.remove.confirm_bulk_{"count":2,"n":2}',
      );

      const deleteRoomMemberBulkApiMock = await mockApiRequest(
        page,
        "DELETE",
        "rooms/abc-def-123/member/bulk",
        { status: 204 },
      );
      roomMembersResponse.data = [];
      roomMembersResponse.meta.total = 0;
      roomMembersResponse.meta.total_no_filter = 0;

      await expect(dialog.getByTestId("dialog-continue-button")).toHaveText(
        "app.yes",
      );
      await dialog.getByTestId("dialog-continue-button").click();

      await expect(deleteRoomMemberBulkApiMock).toHaveReceivedRequest({
        json: {
          users: [6, 7],
        },
      });

      await expect(dialog).toHaveCount(0);
      await expect(
        page.getByTestId("room-members-bulk-delete-button"),
      ).toHaveCount(0);
      await expect(items).toHaveCount(0);
      await expect(page.getByText("rooms.members.nodata")).toBeVisible();
    });

    test.describe("errors", () => {
      test.beforeEach(async ({ page }) => {
        await page.getByTestId("room-members-select-all-checkbox").click();
        await page.getByTestId("room-members-bulk-delete-button").click();
        await expect(
          page.getByTestId("room-members-bulk-delete-dialog"),
        ).toBeVisible();
      });

      test("422 error rejects non-member users", async ({ page }) => {
        const dialog = page.getByTestId("room-members-bulk-delete-dialog");
        await mockApiRequest(
          page,
          "DELETE",
          "rooms/abc-def-123/member/bulk",
          validationErrors(
            {
              "users.0": ["The user 'Laura Rivera' isn't a member."],
            },
            "The user 'Laura Rivera' isn't a member.",
          ),
        );

        await dialog.getByTestId("dialog-continue-button").click();

        await expect(dialog).toBeVisible();
        await expect(dialog).toContainText(
          "The user 'Laura Rivera' isn't a member.",
        );
      });

      test("500 error keeps the selection after the dialog closes and clears validation feedback from the earlier 422 response", async ({
        page,
      }) => {
        const dialog = page.getByTestId("room-members-bulk-delete-dialog");
        await mockApiRequest(
          page,
          "DELETE",
          "rooms/abc-def-123/member/bulk",
          validationErrors(
            {
              "users.0": ["The user 'Laura Rivera' isn't a member."],
            },
            "The user 'Laura Rivera' isn't a member.",
          ),
        );
        await dialog.getByTestId("dialog-continue-button").click();
        await expect(dialog).toContainText(
          "The user 'Laura Rivera' isn't a member.",
        );

        await mockApiRequest(
          page,
          "DELETE",
          "rooms/abc-def-123/member/bulk",
          serverError(),
        );
        await dialog.getByTestId("dialog-continue-button").click();

        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);
        await expect(dialog).toBeVisible();
        await expect(dialog).not.toContainText(
          "The user 'Laura Rivera' isn't a member.",
        );

        await dialog.getByTestId("dialog-cancel-button").click();
        await expect(dialog).toHaveCount(0);

        await expect(
          page.getByTestId("room-members-select-all-checkbox").locator("input"),
        ).toBeChecked();
        for (const index of [0, 1, 2]) {
          await expect(
            page.getByTestId("room-member-item").nth(index).locator("input"),
          ).toBeChecked();
        }
      });
    });

    test("401 error redirects to login", async ({
      page,
      getRoomApiMock,
      getRoomFilesApiMock,
      postParticipantNameCheckApiMock,
    }) => {
      await checkRoomAuthErrors(page, {
        getRoomApiMock,
        getRoomFilesApiMock,
        postParticipantNameCheckApiMock,
        requestApiMock: await mockApiRequest(
          page,
          "DELETE",
          "rooms/abc-def-123/member/bulk",
          { status: 401 },
        ),
        roomTabName: "members",
        triggerRequestActions: async (page) => {
          await page
            .getByTestId("room-members-select-all-checkbox")
            .locator("input")
            .click();
          await page.getByTestId("room-members-bulk-delete-button").click();
          await expect(
            page.getByTestId("room-members-bulk-delete-dialog"),
          ).toBeVisible();
          await page.getByTestId("dialog-continue-button").click();
        },
      });
    });

    test("404 error redirects to the room index", async ({ page }) => {
      await mockApiRequest(
        page,
        "DELETE",
        "rooms/abc-def-123/member/bulk",
        modelNotFound("room", ["abc-def-123"]),
      );

      await page.getByTestId("room-members-select-all-checkbox").click();
      await page.getByTestId("room-members-bulk-delete-button").click();
      await expect(
        page.getByTestId("room-members-bulk-delete-dialog"),
      ).toBeVisible();
      await page.getByTestId("dialog-continue-button").click();

      await expect(page).toHaveURL((url) => url.pathname === "/rooms");
      await expectToastAndClose(page, [
        'app.flash.model_not_found.title_{"model":"app.model.room"}',
        'app.flash.model_not_found.details_{"ids":"abc-def-123"}',
      ]);
    });
  });

  test.describe("bulk import", () => {
    const anna = {
      id: 9,
      firstname: "Anna",
      lastname: "Meyer",
      email: "AnnaMeyer@domain.tld",
      image: null,
    };
    const tom = {
      id: 10,
      firstname: "Tom",
      lastname: "Walter",
      email: "TomWalter@domain.tld",
      image: null,
    };

    test("opens the dialog from the add menu", async ({ page }) => {
      await expect(page.locator("#overlay_menu")).toHaveCount(0);

      await page.getByTestId("room-members-add-button").click();
      await expect(page.locator("#overlay_menu")).toBeVisible();

      await expect(
        page.getByTestId("room-members-bulk-import-dialog"),
      ).toHaveCount(0);
      await expect(page.locator("#overlay_menu_1")).toHaveText(
        "rooms.members.bulk_import_users",
      );
      await page.locator("#overlay_menu_1").click();

      const dialog = page.getByTestId("room-members-bulk-import-dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText("rooms.members.bulk_import_users");
      await expect(dialog.getByTestId("dialog-continue-button")).toHaveText(
        "rooms.members.modals.add.add",
      );
      await expect(dialog.getByTestId("dialog-cancel-button")).toHaveText(
        "app.cancel",
      );
      await expect(dialog.locator("#user-emails")).toHaveValue("");
      await expect(dialog.locator("#user-emails")).toHaveAttribute(
        "placeholder",
        "rooms.members.modals.bulk_import.list_placeholder",
      );

      for (const [group, role, id, value] of [
        ["participant", "participant", "participant", "1"],
        ["moderator", "moderator", "moderator", "2"],
        ["co-owner", "co_owner", "co_owner", "3"],
      ]) {
        const roleGroup = dialog.getByTestId(`${group}-role-group`);
        await expect(roleGroup).toContainText(`rooms.roles.${role}`);
        await expect(roleGroup.locator(`#${id}-role`)).not.toBeChecked();
        await expect(roleGroup.locator(`#${id}-role`)).toHaveValue(value);
      }
    });

    test("imports valid users", async ({ page, roomMembersResponse }) => {
      await page.getByTestId("room-members-add-button").click();
      await page.locator("#overlay_menu_1").click();
      const dialog = page.getByTestId("room-members-bulk-import-dialog");
      await expect(dialog).toBeVisible();

      await dialog
        .locator("#user-emails")
        .fill("AnnaMeyer@domain.tld\nTomWalter@domain.tld");
      await dialog.locator("#moderator-role").click();

      const postRoomMemberBulkApiMock = await mockApiRequest(
        page,
        "POST",
        "rooms/abc-def-123/member/bulk",
        { status: 204, hold: true },
      );
      roomMembersResponse.data.push({ ...anna, role: 2 }, { ...tom, role: 2 });
      roomMembersResponse.meta.per_page = 5;
      roomMembersResponse.meta.total = 5;
      roomMembersResponse.meta.total_no_filter = 5;

      await dialog.getByTestId("dialog-continue-button").click();

      // Loading state
      await test.step("disables the import dialog controls while importing members", async () => {
        await expect(dialog.locator("#participant-role")).toBeDisabled();
        await expect(dialog.locator("#moderator-role")).toBeDisabled();
        await expect(dialog.locator("#co_owner-role")).toBeDisabled();
        await expect(
          dialog.getByTestId("dialog-continue-button"),
        ).toBeDisabled();
        await expect(dialog.getByTestId("dialog-cancel-button")).toBeDisabled();
        await expect(dialog.locator("#user-emails")).toBeDisabled();
      });

      await postRoomMemberBulkApiMock.release();

      await expect(postRoomMemberBulkApiMock).toHaveReceivedRequest({
        json: {
          role: 2,
          user_emails: ["annameyer@domain.tld", "tomwalter@domain.tld"],
        },
      });

      const lists = dialog.getByTestId("room-members-bulk-import-list");
      await expect(lists).toContainText(
        "rooms.members.modals.bulk_import.imported_users",
      );
      const listItems = dialog.getByTestId(
        "room-members-bulk-import-list-item",
      );
      await expect(listItems).toHaveCount(2);
      await expect(listItems.nth(0)).toHaveText("annameyer@domain.tld");
      await expect(listItems.nth(0).locator("button")).toBeDisabled();
      await expect(listItems.nth(1)).toHaveText("tomwalter@domain.tld");
      await expect(listItems.nth(1).locator("button")).toBeDisabled();

      await expect(
        dialog.getByTestId("room-members-copy-and-close-button"),
      ).toHaveCount(0);

      await expect(dialog.getByTestId("dialog-close-button")).toHaveText(
        "app.close",
      );
      await dialog.getByTestId("dialog-close-button").click();

      await expect(dialog).toHaveCount(0);
      const members = page.getByTestId("room-member-item");
      await expect(members).toHaveCount(5);
      for (const email of [anna.email, tom.email]) {
        await expect(members.filter({ hasText: email })).toContainText(
          "rooms.roles.moderator",
        );
      }
    });

    test("clears the selected role and emails when the dialog is opened again", async ({
      page,
      roomMembersResponse,
    }) => {
      await page.getByTestId("room-members-add-button").click();
      await page.locator("#overlay_menu_1").click();
      const dialog = page.getByTestId("room-members-bulk-import-dialog");
      await expect(dialog).toBeVisible();

      await dialog.locator("#user-emails").fill(anna.email);
      await dialog.locator("#moderator-role").click();

      const postRoomMemberBulkApiMock = await mockApiRequest(
        page,
        "POST",
        "rooms/abc-def-123/member/bulk",
        { status: 204 },
      );
      roomMembersResponse.data.push({ ...anna, role: 2 });
      roomMembersResponse.meta.per_page = 4;
      roomMembersResponse.meta.total = 4;
      roomMembersResponse.meta.total_no_filter = 4;
      await dialog.getByTestId("dialog-continue-button").click();
      await postRoomMemberBulkApiMock.waitForRequest();
      await dialog.getByTestId("dialog-close-button").click();
      await expect(dialog).toHaveCount(0);

      await page.getByTestId("room-members-add-button").click();
      await page.locator("#overlay_menu_1").click();
      await expect(dialog).toBeVisible();
      await expect(dialog.locator("#user-emails")).toHaveValue("");
      await expect(dialog.locator("#moderator-role")).not.toBeChecked();
    });

    async function submitBulkImport(page, { emails, role, errors }) {
      await page.getByTestId("room-members-add-button").click();
      await page.locator("#overlay_menu_1").click();
      const dialog = page.getByTestId("room-members-bulk-import-dialog");
      await expect(dialog).toBeVisible();
      await dialog.locator("#user-emails").fill(emails);
      await dialog.locator(`#${role}-role`).click();

      const postRoomMemberBulkApiMock = await mockApiRequest(
        page,
        "POST",
        "rooms/abc-def-123/member/bulk",
        validationErrors(errors),
      );
      await dialog.getByTestId("dialog-continue-button").click();
      return postRoomMemberBulkApiMock;
    }

    test.describe("valid and invalid users", () => {
      const mixedImport = {
        emails:
          "\n\n\nAnnaMeyer@domain.tld\ntomwalter@do  main  .tld\n\nnotAn\tE  ma il\ninvalidemail@domain.tld\n\n\n",
        role: "co_owner",
        errors: {
          "user_emails.2": ["notanemail must be a valid email address."],
          "user_emails.3": ["No user was found with this e-mail"],
        },
      };

      test("submits normalized email addresses with the co-owner role", async ({
        page,
      }) => {
        const postRoomMemberBulkApiMock = await submitBulkImport(
          page,
          mixedImport,
        );
        const dialog = page.getByTestId("room-members-bulk-import-dialog");
        await expect(postRoomMemberBulkApiMock).toHaveReceivedRequest({
          json: {
            role: 3,
            user_emails: [
              "annameyer@domain.tld",
              "tomwalter@domain.tld",
              "notanemail",
              "invalidemail@domain.tld",
            ],
          },
        });

        await expect(dialog.getByTestId("dialog-back-button")).toHaveText(
          "app.back",
        );
        await dialog.getByTestId("dialog-back-button").click();
        await expect(dialog.locator("#user-emails")).toHaveValue(
          "\n\n\nAnnaMeyer@domain.tld\ntomwalter@do  main  .tld\n\nnotAn\tE  ma il\ninvalidemail@domain.tld\n\n\n",
        );
      });

      test("shows the users that can and cannot be imported", async ({
        page,
      }) => {
        await submitBulkImport(page, mixedImport);

        const dialog = page.getByTestId("room-members-bulk-import-dialog");
        const lists = dialog.getByTestId("room-members-bulk-import-list");
        await expect(lists).toHaveCount(2);

        await expect(lists.nth(0)).toContainText(
          "rooms.members.modals.bulk_import.can_import_users",
        );
        const importable = lists
          .nth(0)
          .getByTestId("room-members-bulk-import-list-item");
        await expect(importable).toHaveCount(2);
        await expect(importable.nth(0)).toHaveText("annameyer@domain.tld");
        await expect(importable.nth(0).locator("button")).toBeDisabled();
        await expect(importable.nth(1)).toHaveText("tomwalter@domain.tld");
        await expect(importable.nth(1).locator("button")).toBeDisabled();

        await expect(lists.nth(1)).toContainText(
          "rooms.members.modals.bulk_import.cannot_import_users",
        );
        const invalid = lists
          .nth(1)
          .getByTestId("room-members-bulk-import-list-item");
        await expect(invalid).toHaveCount(2);

        // The details of the errors are hidden until the item is opened
        await expect(
          invalid.nth(0).getByText("notanemail", { exact: true }),
        ).toBeVisible();
        await expect(
          invalid.nth(0).getByText("notanemail must be a valid email address."),
        ).toBeHidden();
        await invalid.nth(0).getByRole("button").click();
        await expect(
          invalid.nth(0).getByText("notanemail must be a valid email address."),
        ).toBeVisible();

        await expect(
          invalid.nth(1).getByText("invalidemail@domain.tld", { exact: true }),
        ).toBeVisible();
        await expect(
          invalid.nth(1).getByText("No user was found with this e-mail"),
        ).toBeHidden();
        await invalid.nth(1).getByRole("button").click();
        await expect(
          invalid.nth(1).getByText("No user was found with this e-mail"),
        ).toBeVisible();

        await expect(dialog).toContainText(
          "rooms.members.modals.bulk_import.import_importable_question",
        );
      });

      test.describe("importing only valid users", () => {
        async function importValidUsers(page) {
          const postRoomMemberBulkValidationApiMock = await submitBulkImport(
            page,
            mixedImport,
          );
          const dialog = page.getByTestId("room-members-bulk-import-dialog");
          await expect(
            dialog.getByTestId("room-members-bulk-import-list"),
          ).toHaveCount(2);

          const postRoomMemberBulkApiMock =
            postRoomMemberBulkValidationApiMock.respondWith({ status: 204 });

          await expect(dialog.getByTestId("dialog-continue-button")).toHaveText(
            'rooms.members.modals.bulk_import.import_importable_button_{"count":2,"n":2}',
          );
          await dialog.getByTestId("dialog-continue-button").click();
          return postRoomMemberBulkApiMock;
        }

        test("shows which users were imported and which were rejected", async ({
          page,
        }) => {
          const postRoomMemberBulkApiMock = await importValidUsers(page);
          const dialog = page.getByTestId("room-members-bulk-import-dialog");
          await expect(postRoomMemberBulkApiMock).toHaveReceivedRequest({
            json: {
              role: 3,
              user_emails: ["annameyer@domain.tld", "tomwalter@domain.tld"],
            },
          });

          const lists = dialog.getByTestId("room-members-bulk-import-list");
          await expect(lists).toHaveCount(2);

          await expect(lists.nth(0)).toContainText(
            "rooms.members.modals.bulk_import.imported_users",
          );
          const imported = lists
            .nth(0)
            .getByTestId("room-members-bulk-import-list-item");
          await expect(imported).toHaveCount(2);
          await expect(imported.nth(0)).toHaveText("annameyer@domain.tld");
          await expect(imported.nth(0).locator("button")).toBeDisabled();
          await expect(imported.nth(1)).toHaveText("tomwalter@domain.tld");
          await expect(imported.nth(1).locator("button")).toBeDisabled();

          await expect(lists.nth(1)).toContainText(
            "rooms.members.modals.bulk_import.could_not_import_users",
          );
          const invalid = lists
            .nth(1)
            .getByTestId("room-members-bulk-import-list-item");
          await expect(invalid).toHaveCount(2);

          await expect(
            invalid.nth(0).getByText("notanemail", { exact: true }),
          ).toBeVisible();
          await expect(
            invalid
              .nth(0)
              .getByText("notanemail must be a valid email address."),
          ).toBeHidden();
          await invalid.nth(0).getByRole("button").click();
          await expect(
            invalid
              .nth(0)
              .getByText("notanemail must be a valid email address."),
          ).toBeVisible();

          await expect(
            invalid
              .nth(1)
              .getByText("invalidemail@domain.tld", { exact: true }),
          ).toBeVisible();
          await expect(
            invalid.nth(1).getByText("No user was found with this e-mail"),
          ).toBeHidden();
          await invalid.nth(1).getByRole("button").click();
          await expect(
            invalid.nth(1).getByText("No user was found with this e-mail"),
          ).toBeVisible();

          await expect(dialog.getByTestId("dialog-close-button")).toHaveText(
            "app.close",
          );
        });

        test("copies the invalid users and closes the dialog", async ({
          page,
          readClipboard,
          roomMembersResponse,
        }) => {
          roomMembersResponse.data.push(
            { ...anna, role: 3 },
            { ...tom, role: 3 },
          );
          roomMembersResponse.meta.per_page = 5;
          roomMembersResponse.meta.total = 5;
          roomMembersResponse.meta.total_no_filter = 5;

          const postRoomMemberBulkApiMock = await importValidUsers(page);
          const dialog = page.getByTestId("room-members-bulk-import-dialog");
          await postRoomMemberBulkApiMock.waitForRequest();

          const copyButton = dialog.getByTestId(
            "room-members-copy-and-close-button",
          );
          await expect(copyButton).toHaveText(
            'rooms.members.modals.bulk_import.copy_and_close_{"count":2,"n":2}',
          );
          await copyButton.click();

          expect((await readClipboard()).readText).toBe(
            "notanemail\ninvalidemail@domain.tld",
          );

          await expect(dialog).toHaveCount(0);
          await expectToastAndClose(
            page,
            'rooms.members.modals.bulk_import.copied_invalid_users_{"count":2,"n":2}',
          );
          const members = page.getByTestId("room-member-item");
          await expect(members).toHaveCount(5);
          for (const email of [anna.email, tom.email]) {
            await expect(members.filter({ hasText: email })).toContainText(
              "rooms.roles.co_owner",
            );
          }
        });
      });
    });

    test.describe("only invalid users", () => {
      const invalidImport = {
        emails: "invalidEmail@domain.tld\nnotAnEmail",
        role: "participant",
        errors: {
          "user_emails.0": ["No user was found with this e-mail"],
          "user_emails.1": ["notanemail must be a valid email adress."],
        },
      };

      test("submits normalized email addresses with the participant role", async ({
        page,
      }) => {
        const postRoomMemberBulkApiMock = await submitBulkImport(
          page,
          invalidImport,
        );

        const dialog = page.getByTestId("room-members-bulk-import-dialog");
        await expect(postRoomMemberBulkApiMock).toHaveReceivedRequest({
          json: {
            role: 1,
            user_emails: ["invalidemail@domain.tld", "notanemail"],
          },
        });

        await expect(dialog.getByTestId("dialog-back-button")).toHaveText(
          "app.back",
        );
        await dialog.getByTestId("dialog-back-button").click();
        await expect(dialog.locator("#user-emails")).toHaveValue(
          "invalidEmail@domain.tld\nnotAnEmail",
        );
      });

      test("shows only the users that cannot be imported", async ({ page }) => {
        await submitBulkImport(page, invalidImport);

        const dialog = page.getByTestId("room-members-bulk-import-dialog");
        const lists = dialog.getByTestId("room-members-bulk-import-list");
        await expect(lists).toHaveCount(1);
        await expect(lists.nth(0)).toContainText(
          "rooms.members.modals.bulk_import.cannot_import_users",
        );

        const invalid = lists
          .nth(0)
          .getByTestId("room-members-bulk-import-list-item");
        await expect(invalid).toHaveCount(2);

        await expect(
          invalid.nth(0).getByText("invalidemail@domain.tld", { exact: true }),
        ).toBeVisible();
        await expect(
          invalid.nth(0).getByText("No user was found with this e-mail"),
        ).toBeHidden();
        await invalid.nth(0).getByRole("button").click();
        await expect(
          invalid.nth(0).getByText("No user was found with this e-mail"),
        ).toBeVisible();

        await expect(
          invalid.nth(1).getByText("notanemail", { exact: true }),
        ).toBeVisible();
        await expect(
          invalid.nth(1).getByText("notanemail must be a valid email adress."),
        ).toBeHidden();
        await invalid.nth(1).getByRole("button").click();
        await expect(
          invalid.nth(1).getByText("notanemail must be a valid email adress."),
        ).toBeVisible();

        // No button to import the valid users
        await expect(dialog.getByTestId("dialog-continue-button")).toHaveCount(
          0,
        );
      });

      test("imports a valid user after going back", async ({
        page,
        roomMembersResponse,
      }) => {
        const postRoomMemberBulkValidationApiMock = await submitBulkImport(
          page,
          invalidImport,
        );

        const dialog = page.getByTestId("room-members-bulk-import-dialog");
        await expect(
          dialog.getByTestId("room-members-bulk-import-list"),
        ).toHaveCount(1);

        await dialog.getByTestId("dialog-back-button").click();
        await dialog.locator("#user-emails").clear();
        await dialog.locator("#user-emails").fill("maxdoe@domain.tld");

        const postRoomMemberBulkApiMock =
          postRoomMemberBulkValidationApiMock.respondWith({ status: 204 });
        roomMembersResponse.data.unshift({
          id: 2,
          firstname: "Max",
          lastname: "Doe",
          email: "maxdoe@domain.tld",
          role: 1,
          image: null,
        });
        roomMembersResponse.meta.per_page = 4;
        roomMembersResponse.meta.total = 4;
        roomMembersResponse.meta.total_no_filter = 4;

        await dialog.getByTestId("dialog-continue-button").click();

        await expect(postRoomMemberBulkApiMock).toHaveReceivedRequest({
          json: {
            role: 1,
            user_emails: ["maxdoe@domain.tld"],
          },
        });

        const lists = dialog.getByTestId("room-members-bulk-import-list");
        await expect(lists).toHaveCount(1);
        await expect(lists.nth(0)).toContainText(
          "rooms.members.modals.bulk_import.imported_users",
        );
        const imported = lists
          .nth(0)
          .getByTestId("room-members-bulk-import-list-item");
        await expect(imported).toHaveCount(1);
        await expect(imported.nth(0)).toHaveText("maxdoe@domain.tld");
        await expect(imported.nth(0).locator("button")).toBeDisabled();

        await expect(dialog.getByTestId("dialog-close-button")).toHaveText(
          "app.close",
        );
        await dialog.getByTestId("dialog-close-button").click();

        await expect(dialog).toHaveCount(0);
        const members = page.getByTestId("room-member-item");
        await expect(members).toHaveCount(4);
        await expect(
          members.filter({ hasText: "maxdoe@domain.tld" }),
        ).toContainText("rooms.roles.participant");
      });
    });

    test.describe("errors", () => {
      test.beforeEach(async ({ page }) => {
        await page.getByTestId("room-members-add-button").click();
        await page.locator("#overlay_menu_1").click();
        await expect(
          page.getByTestId("room-members-bulk-import-dialog"),
        ).toBeVisible();
      });

      test("422 error shows feedback for invalid email addresses", async ({
        page,
      }) => {
        const dialog = page.getByTestId("room-members-bulk-import-dialog");
        await dialog.locator("#user-emails").fill("\n");
        await mockApiRequest(
          page,
          "POST",
          "rooms/abc-def-123/member/bulk",
          validationErrors(
            { user_emails: ["The user emails field is required."] },
            "The user emails field is required.",
          ),
        );

        await dialog.getByTestId("dialog-continue-button").click();

        await expect(dialog).toBeVisible();
        await expect(dialog).toContainText(
          "The user emails field is required.",
        );
      });

      test("422 error replaces the previous validation feedback", async ({
        page,
      }) => {
        const dialog = page.getByTestId("room-members-bulk-import-dialog");
        await dialog.locator("#user-emails").fill("\n");
        await mockApiRequest(
          page,
          "POST",
          "rooms/abc-def-123/member/bulk",
          validationErrors(
            { user_emails: ["The user emails field is required."] },
            "The user emails field is required.",
          ),
        );
        await dialog.getByTestId("dialog-continue-button").click();
        await expect(dialog).toContainText(
          "The user emails field is required.",
        );

        await dialog.locator("#user-emails").fill("\nlaurawrivera@domain.tld");
        await mockApiRequest(
          page,
          "POST",
          "rooms/abc-def-123/member/bulk",
          validationErrors(
            { role: ["The selected role is invalid."] },
            "The selected role is invalid.",
          ),
        );
        await dialog.getByTestId("dialog-continue-button").click();

        await expect(dialog).toContainText("The selected role is invalid.");
        await expect(dialog).not.toContainText(
          "The user emails field is required.",
        );
      });

      test("500 error keeps the entered emails and clears validation feedback from the earlier 422 response", async ({
        page,
      }) => {
        const dialog = page.getByTestId("room-members-bulk-import-dialog");
        await dialog.locator("#user-emails").fill("\nlaurawrivera@domain.tld");
        await mockApiRequest(
          page,
          "POST",
          "rooms/abc-def-123/member/bulk",
          validationErrors(
            { role: ["The selected role is invalid."] },
            "The selected role is invalid.",
          ),
        );
        await dialog.getByTestId("dialog-continue-button").click();
        await expect(dialog).toContainText("The selected role is invalid.");

        await mockApiRequest(
          page,
          "POST",
          "rooms/abc-def-123/member/bulk",
          serverError(),
        );
        await dialog.getByTestId("dialog-continue-button").click();

        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);
        await expect(dialog).toBeVisible();
        await expect(dialog).not.toContainText("The selected role is invalid.");
        await expect(dialog.locator("#user-emails")).toHaveValue(
          "\nlaurawrivera@domain.tld",
        );

        await dialog.getByTestId("dialog-header-close-button").click();
        await expect(dialog).toHaveCount(0);
      });
    });

    test("401 error redirects to login", async ({
      page,
      getRoomApiMock,
      getRoomFilesApiMock,
      postParticipantNameCheckApiMock,
    }) => {
      await checkRoomAuthErrors(page, {
        getRoomApiMock,
        getRoomFilesApiMock,
        postParticipantNameCheckApiMock,
        requestApiMock: await mockApiRequest(
          page,
          "POST",
          "rooms/abc-def-123/member/bulk",
          { status: 401 },
        ),
        roomTabName: "members",
        triggerRequestActions: async (page) => {
          await page.getByTestId("room-members-add-button").click();
          await expect(page.locator("#overlay_menu_1")).toHaveText(
            "rooms.members.bulk_import_users",
          );
          await page.locator("#overlay_menu_1").click();
          await expect(
            page.getByTestId("room-members-bulk-import-dialog"),
          ).toBeVisible();
          await page.locator("#user-emails").fill("\n");
          await page.getByTestId("dialog-continue-button").click();
        },
      });
    });

    test("404 error redirects to the room index", async ({ page }) => {
      await mockApiRequest(
        page,
        "POST",
        "rooms/abc-def-123/member/bulk",
        modelNotFound("room", ["abc-def-123"]),
      );

      await page.getByTestId("room-members-add-button").click();
      await page.locator("#overlay_menu_1").click();
      await expect(
        page.getByTestId("room-members-bulk-import-dialog"),
      ).toBeVisible();
      await page.locator("#user-emails").fill("\n");
      await page.getByTestId("dialog-continue-button").click();

      await expect(page).toHaveURL((url) => url.pathname === "/rooms");
      await expectToastAndClose(page, [
        'app.flash.model_not_found.title_{"model":"app.model.room"}',
        'app.flash.model_not_found.details_{"ids":"abc-def-123"}',
      ]);
    });
  });
});
