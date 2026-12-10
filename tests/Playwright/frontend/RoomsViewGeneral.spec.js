import { test as roomFileControllerTest } from "../support/fixtures/roomFileController.js";
import { test as roomTypeControllerTest } from "../support/fixtures/roomTypeController.js";
import { mergeTests } from "@playwright/test";
import { test as roomControllerTest } from "../support/fixtures/roomController.js";
import { test as participantNameCheckTest } from "../support/fixtures/participantNameCheck.js";
import { test as browserApisTest } from "../support/fixtures/browserApis.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";

import { expectAuthToken, expectNoAuthToken } from "../support/room.js";
import {
  mockApiRequest,
  unauthorized,
  forbidden,
  modelNotFound,
  serverError,
} from "../support/api.js";
import { readTestData } from "../support/testData.js";

const test = mergeTests(
  roomControllerTest,
  participantNameCheckTest,
  browserApisTest,
  roomFileControllerTest,
  roomTypeControllerTest,
);

test.use({ roomFilesFixtureName: "roomFilesNoDetails.json" });

test.describe("Rooms view general", () => {
  test.use({ authenticated: true });

  test.describe("room view by role", () => {
    const ALL_TABS = [
      "description",
      "members",
      "tokens",
      "files",
      "recordings",
      "history",
      "settings",
    ];
    const MEMBER_TABS = ["files", "recordings"];

    const ROLES = [
      {
        name: "member",
        roomData: {
          owner: { id: 2, name: "Max Doe" },
          last_meeting: {
            start: "2023-08-21T08:18:28.000000Z",
            end: "2023-08-21T08:20:28.000000Z",
          },
          allow_membership: true,
          is_member: true,
        },
        owner: "Max Doe",
        meetingText:
          'rooms.index.room_component.last_ran_till_{"date":"08/21/2023, 10:20"}',
        canEndMembership: true,
        canJoinMembership: false,
        tabs: MEMBER_TABS,
        content: "rooms.files.title",
        canShare: false,
      },
      {
        name: "moderator",
        roomData: {
          owner: { id: 2, name: "Max Doe" },
          allow_membership: true,
          is_member: true,
          is_moderator: true,
        },
        owner: "Max Doe",
        meetingText: "rooms.index.room_component.never_started",
        canEndMembership: true,
        canJoinMembership: false,
        tabs: MEMBER_TABS,
        content: "rooms.files.title",
        canShare: true,
      },
      {
        name: "co-owner",
        roomData: {
          owner: { id: 2, name: "Max Doe" },
          last_meeting: { start: "2023-08-21T08:18:28.000000Z", end: null },
          allow_membership: true,
          is_member: true,
          is_co_owner: true,
        },
        owner: "Max Doe",
        meetingText:
          'rooms.index.room_component.running_since_{"date":"08/21/2023, 10:18"}',
        canEndMembership: true,
        canJoinMembership: false,
        tabs: ALL_TABS,
        content: "rooms.description.title",
        canShare: true,
      },
      {
        name: "owner",
        roomData: {
          short_description: "Room short description",
          allow_membership: true,
        },
        owner: "John Doe",
        shortDescription: "Room short description",
        meetingText: "rooms.index.room_component.never_started",
        canEndMembership: false,
        canJoinMembership: false,
        tabs: ALL_TABS,
        content: "rooms.description.title",
        canShare: true,
      },
      {
        name: "user with rooms.viewAll permission",
        permissions: ["rooms.viewAll"],
        roomData: {
          owner: { id: 2, name: "Max Doe" },
          allow_membership: true,
        },
        owner: "Max Doe",
        meetingText: "rooms.index.room_component.never_started",
        canEndMembership: false,
        canJoinMembership: true,
        tabs: ALL_TABS,
        content: "rooms.description.title",
        canShare: true,
      },
    ];

    for (const role of ROLES) {
      test.describe(role.name, () => {
        test.beforeEach(async ({ page, roomResponse, currentUserResponse }) => {
          if (role.permissions) {
            currentUserResponse.data.permissions = role.permissions;
            roomResponse.data.current_user.permissions = role.permissions;
          }
          Object.assign(roomResponse.data, role.roomData);
          await page.goto("/rooms/abc-def-123");
          await expect(page.getByTestId("reload-room-button")).toBeVisible();
        });

        test("shows the room header and hides the participant name", async ({
          page,
        }) => {
          await expect(page).toHaveTitle("Meeting One - PILOS Test");
          await expect(page.getByText("Meeting One").first()).toBeVisible();
          await expect(page.getByText(role.owner).first()).toBeVisible();
          if (role.shortDescription) {
            await expect(page.getByText(role.shortDescription)).toBeVisible();
          }
          await expect(page.getByText(role.meetingText)).toBeVisible();

          await expect(page.getByTestId("participant-name-field")).toHaveCount(
            0,
          );
          await expect(
            page.getByText("rooms.name_in_video_conference"),
          ).toHaveCount(0);
          await expect(
            page.getByTestId("change-participant-name-button"),
          ).toHaveCount(0);
        });

        test("shows the room action buttons for the role", async ({ page }) => {
          await expect(page.getByTestId("reload-room-button")).toBeVisible();
          await expect(page.getByTestId("room-favorites-button")).toBeVisible();

          const join = page.getByTestId("room-join-membership-button");
          if (role.canJoinMembership) {
            await expect(join).toBeVisible();
          } else {
            await expect(join).toHaveCount(0);
          }

          const end = page.getByTestId("room-end-membership-button");
          if (role.canEndMembership) {
            await expect(end).toBeVisible();
          } else {
            await expect(end).toHaveCount(0);
          }

          const share = page.getByTestId("room-share-button");
          if (role.canShare) {
            await expect(share).toBeAttached();
          } else {
            await expect(share).toHaveCount(0);
          }
        });

        test("shows the tabs and content for the role", async ({ page }) => {
          for (const tab of ALL_TABS) {
            const tabLocator = page.locator(`#tab-${tab}`);
            if (role.tabs.includes(tab)) {
              await expect(tabLocator).toBeVisible();
            } else {
              await expect(tabLocator).toHaveCount(0);
            }
          }
          await expect(page.getByText(role.content).first()).toBeVisible();
        });
      });
    }
  });

  test.describe("keyboard navigation", () => {
    test("supports keyboard navigation between room tabs", async ({ page }) => {
      await page.goto("/rooms/abc-def-123");

      await expect(page.locator("#tab-description")).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await page.locator("#tab-description").focus();

      await test.step("wraps from the first tab to the last tab and back", async () => {
        await page.keyboard.press("ArrowLeft");
        await expect(page.locator("#tab-settings")).toBeFocused();
        await expect(page.locator("#tab-settings")).toHaveAttribute(
          "aria-selected",
          "false",
        );

        await page.keyboard.press("ArrowRight");
        await expect(page.locator("#tab-description")).toBeFocused();
        await expect(page.locator("#tab-description")).toHaveAttribute(
          "aria-selected",
          "true",
        );
      });

      await test.step("moves focus across multiple tabs without activating them", async () => {
        await page.keyboard.press("ArrowRight");

        await expect(page.locator("#tab-members")).toBeFocused();
        await expect(page.locator("#tab-members")).toHaveAttribute(
          "aria-selected",
          "false",
        );

        await page.keyboard.press("ArrowRight");
        await expect(page.locator("#tab-tokens")).toBeFocused();
        await expect(page.locator("#tab-tokens")).toHaveAttribute(
          "aria-selected",
          "false",
        );

        await page.keyboard.press("ArrowRight");
        await expect(page.locator("#tab-files")).toBeFocused();
        await expect(page.locator("#tab-files")).toHaveAttribute(
          "aria-selected",
          "false",
        );
      });

      await test.step("activates the focused tab when pressing Enter", async () => {
        await page.keyboard.press("Enter");

        await expect(page.locator("#tab-files")).toBeFocused();
        await expect(page.locator("#tab-files")).toHaveAttribute(
          "aria-selected",
          "true",
        );

        await expect(page.locator("#panel-files")).toBeVisible();
        await expect(page).toHaveURL((url) => url.href.includes("#tab=files"));
      });
    });

    test("supports keyboard navigation relative to the selected tab through the URL hash", async ({
      page,
    }) => {
      await page.goto("/rooms/abc-def-123#tab=files");

      await expect(page.locator("#tab-files")).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await page.locator("#tab-files").focus();

      await page.keyboard.press("ArrowLeft");
      await expect(page.locator("#tab-tokens")).toBeFocused();

      await page.keyboard.press("ArrowRight");
      await expect(page.locator("#tab-files")).toBeFocused();
    });

    test("supports keyboard navigation relative to the selected tab with the mouse", async ({
      page,
    }) => {
      await page.goto("/rooms/abc-def-123");
      await page.locator("#tab-files").click();

      await expect(page.locator("#tab-files")).toHaveAttribute(
        "aria-selected",
        "true",
      );

      await page.keyboard.press("ArrowRight");
      await expect(page.locator("#tab-recordings")).toBeFocused();

      await page.keyboard.press("ArrowLeft");
      await expect(page.locator("#tab-files")).toBeFocused();
    });
  });

  test("room view with invalid tab hash", async ({ page, roomResponse }) => {
    roomResponse.data.short_description = "Room short description";
    roomResponse.data.allow_membership = true;

    await page.goto("/rooms/abc-def-123#tab=invalid");

    // Check that description tab is shown
    await expect(
      page.getByText("rooms.description.title").first(),
    ).toBeVisible();

    // Check that invalid tab hash is cleared
    await expect(page).toHaveURL(
      (url) =>
        url.href.includes("/rooms/abc-def-123") &&
        !url.href.includes("tab=invalid"),
    );
  });

  test.describe("streaming tab", () => {
    test.beforeEach(
      async ({ configResponse, currentUserResponse, roomResponse }) => {
        configResponse.data.general.hide_disabled_features = true;
        configResponse.data.streaming.enabled = true;
        currentUserResponse.data.permissions = ["rooms.viewAll"];
        roomResponse.data.owner = { id: 2, name: "Max Doe" };
        roomResponse.data.allow_membership = true;
        roomResponse.data.current_user.permissions = ["rooms.viewAll"];
      },
    );

    test("shows the streaming tab when the feature is enabled", async ({
      page,
      roomResponse,
    }) => {
      roomResponse.data.type.features.streaming.enabled = true;
      await page.goto("/rooms/abc-def-123");

      await expect(page).toHaveTitle("Meeting One - PILOS Test");
      const tab = page.locator("#tab-streaming");
      await expect(tab).toBeVisible();
      await expect(tab).toHaveAttribute("data-feature-disabled", "false");
    });

    test("disabled and hidden", async ({ page, roomResponse }) => {
      roomResponse.data.type.features.streaming.enabled = false;
      await page.goto("/rooms/abc-def-123");

      await expect(page).toHaveTitle("Meeting One - PILOS Test");
      await expect(page.locator("#tab-files")).toBeVisible();
      await expect(page.locator("#tab-streaming")).toHaveCount(0);
    });

    test("disabled for the room type and shown", async ({
      page,
      configResponse,
      roomResponse,
    }) => {
      configResponse.data.general.hide_disabled_features = false;
      roomResponse.data.type.features.streaming.enabled = false;
      await page.goto("/rooms/abc-def-123");

      const tab = page.locator("#tab-streaming");
      await expect(tab).toBeAttached();
      await expect(tab).toHaveAttribute("data-feature-disabled", "true");

      const dialog = page.getByTestId("room-feature-disabled-dialog");
      await expect(dialog).toHaveCount(0);

      await tab.click();

      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(
        'rooms.feature_disabled_roomtype_{"name":"rooms.streaming.title"}',
      );
      await dialog.getByTestId("dialog-close-button").click();
      await expect(dialog).toBeHidden();
    });

    test("disabled system wide and shown", async ({
      page,
      configResponse,
      roomResponse,
    }) => {
      configResponse.data.general.hide_disabled_features = false;
      configResponse.data.streaming.enabled = false;
      roomResponse.data.type.features.streaming.enabled = false;
      await page.goto("/rooms/abc-def-123");

      const tab = page.locator("#tab-streaming");
      await expect(tab).toBeAttached();
      await expect(tab).toHaveAttribute("data-feature-disabled", "true");

      const dialog = page.getByTestId("room-feature-disabled-dialog");
      await expect(dialog).toHaveCount(0);

      await tab.click();

      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(
        'rooms.feature_disabled_system_{"name":"rooms.streaming.title"}',
      );
      await dialog.getByTestId("dialog-close-button").click();
      await expect(dialog).toBeHidden();
    });
  });

  test("hides the recordings tab when recordings are disabled", async ({
    page,
    configResponse,
  }) => {
    configResponse.data.recording.enabled = false;

    await page.goto("/rooms/abc-def-123#tab=recordings");

    await expect(page.locator("#tab-recordings")).toHaveCount(0);
    await expect(
      page.getByText("rooms.description.title").first(),
    ).toBeVisible();
    await expect(page).toHaveURL(
      (url) =>
        url.href.includes("/rooms/abc-def-123") &&
        !url.href.includes("tab=recordings"),
    );
  });

  test.describe("share room", () => {
    test.use({ permissions: ["clipboard-read", "clipboard-write"] });

    test.describe("with access code", () => {
      test.beforeEach(async ({ page, roomResponse }) => {
        roomResponse.data.name = 'Meeting One <script>alert("XSS")</script>';
        roomResponse.data.short_description = "Room short description";
        roomResponse.data.allow_membership = true;
        roomResponse.data.legacy_code = false;
        roomResponse.data.access_code = "508307005";
        await page.goto("/rooms/abc-def-123");
        await expect(page).toHaveTitle(
          'Meeting One <script>alert("XSS")</script> - PILOS Test',
        );
        await page.getByTestId("room-share-button").click();
        await expect(page.locator("#invitationLink")).toBeVisible();
      });

      test("shows link and code", async ({ page, baseURL }) => {
        await expect(page.locator("#invitationLink")).toHaveValue(
          `${baseURL}/rooms/abc-def-123#accessCode=508307005`,
        );
        await expect(page.locator("#invitationCode")).toHaveValue(
          "508-307-005",
        );
      });

      test("copy invitation message", async ({
        page,
        baseURL,
        readClipboard,
      }) => {
        const link = `${baseURL}/rooms/abc-def-123#accessCode=508307005`;
        await page.getByTestId("room-copy-invitation-button").click();
        await expectToastAndClose(page, "rooms.invitation.copied_message");

        const message =
          'rooms.invitation.room_{"roomname":"Meeting One <script>alert(\\"XSS\\")</script>","platform":"PILOS Test"}';
        const expectedText = `${message}\nrooms.invitation.link: ${link}\nrooms.invitation.code: 508-307-005`;
        const expectedHtml = `<p>${message.replaceAll("<", "&lt;").replaceAll(">", "&gt;")}<br>rooms.invitation.link: <a href="${link}">${link}</a><br>rooms.invitation.code: 508-307-005</p>`;
        const clipboard = await readClipboard();
        expect(clipboard.readText).toBe(expectedText);
        expect(clipboard.types).toContain("text/plain");
        expect(clipboard.types).toContain("text/html");
        expect(clipboard.text).toBe(expectedText);
        expect(clipboard.html).toContain(expectedHtml);
      });

      test("copy room link", async ({ page, baseURL, readClipboard }) => {
        const link = `${baseURL}/rooms/abc-def-123#accessCode=508307005`;
        await page.getByTestId("room-invitation-copy-link-button").click();
        await expectToastAndClose(page, "rooms.invitation.copied_url");

        const clipboard = await readClipboard();
        expect(clipboard.readText).toBe(link);
        expect(clipboard.types).toContain("text/plain");
        expect(clipboard.types).toContain("text/html");
        expect(clipboard.text).toBe(link);
        expect(clipboard.html).toContain(`<a href="${link}">${link}</a>`);
      });

      test("copy room access code", async ({ page, readClipboard }) => {
        await page.getByTestId("room-invitation-copy-code-button").click();
        await expectToastAndClose(page, "rooms.invitation.copied_code");

        expect((await readClipboard()).readText).toBe("508-307-005");
      });
    });

    for (const code of ["012345", "012abc"]) {
      test.describe(`with legacy access code ${code}`, () => {
        test.beforeEach(async ({ page, roomResponse }) => {
          roomResponse.data.short_description = "Room short description";
          roomResponse.data.allow_membership = true;
          roomResponse.data.legacy_code = true;
          roomResponse.data.access_code = code;
          await page.goto("/rooms/abc-def-123");
          await expect(page.getByTestId("reload-room-button")).toBeVisible();
          await page.getByTestId("room-share-button").click();
          await expect(page.locator("#invitationLink")).toBeVisible();
        });

        test("shows link and code", async ({ page, baseURL }) => {
          await expect(page.locator("#invitationLink")).toHaveValue(
            `${baseURL}/rooms/abc-def-123#accessCode=${code}`,
          );
          await expect(page.locator("#invitationCode")).toHaveValue(code);
        });

        test("copy invitation message", async ({
          page,
          baseURL,
          readClipboard,
        }) => {
          await page.getByTestId("room-copy-invitation-button").click();
          await expectToastAndClose(page, "rooms.invitation.copied_message");
          expect((await readClipboard()).readText).toBe(
            'rooms.invitation.room_{"roomname":"Meeting One","platform":"PILOS Test"}\n' +
              `rooms.invitation.link: ${baseURL}/rooms/abc-def-123#accessCode=${code}\n` +
              `rooms.invitation.code: ${code}`,
          );
        });

        test("copy room access code", async ({ page, readClipboard }) => {
          await page.getByTestId("room-invitation-copy-code-button").click();
          await expectToastAndClose(page, "rooms.invitation.copied_code");

          expect((await readClipboard()).readText).toBe(code);
        });
      });
    }

    test.describe("without access code", () => {
      test.beforeEach(async ({ page, roomResponse }) => {
        roomResponse.data.short_description = "Room short description";
        roomResponse.data.allow_membership = true;
        roomResponse.data.legacy_code = false;
        roomResponse.data.access_code = null;
        await page.goto("/rooms/abc-def-123");
        await expect(page.getByTestId("reload-room-button")).toBeVisible();
        await page.getByTestId("room-share-button").click();
        await expect(page.locator("#invitationLink")).toBeVisible();
      });

      test("shows link but no code", async ({ page, baseURL }) => {
        await expect(page.locator("#invitationLink")).toHaveValue(
          `${baseURL}/rooms/abc-def-123`,
        );
        await expect(page.locator("#invitationCode")).toHaveCount(0);
      });

      test("copy invitation message", async ({
        page,
        baseURL,
        readClipboard,
      }) => {
        const link = `${baseURL}/rooms/abc-def-123`;
        await page.getByTestId("room-copy-invitation-button").click();
        await expectToastAndClose(page, "rooms.invitation.copied_message");

        const message =
          'rooms.invitation.room_{"roomname":"Meeting One","platform":"PILOS Test"}';
        const expectedText = `${message}\nrooms.invitation.link: ${link}`;
        const expectedHtml = `<p>${message}<br>rooms.invitation.link: <a href="${link}">${link}</a></p>`;
        const clipboard = await readClipboard();
        expect(clipboard.readText).toBe(expectedText);
        expect(clipboard.types).toContain("text/plain");
        expect(clipboard.types).toContain("text/html");
        expect(clipboard.text).toBe(expectedText);
        expect(clipboard.html).toContain(expectedHtml);
      });

      test("copy room access code is not available", async ({ page }) => {
        await expect(
          page.getByTestId("room-copy-invitation-button"),
        ).toBeVisible();
        await expect(
          page.getByTestId("room-invitation-copy-code-button"),
        ).toHaveCount(0);
      });

      test("focus handling of the popover", async ({ page }) => {
        // Focus on close button
        await page.keyboard.press("Tab");
        const closeButton = page.getByTestId("popover-close-button");
        await expect(closeButton).toBeFocused();
        await closeButton.click();
        await expect(page.locator("#invitationLink")).toBeHidden();

        // Focus should be back on the share button
        await expect(page.getByTestId("room-share-button")).toBeFocused();
      });
    });
  });

  test.describe("membership", () => {
    test.beforeEach(async ({ roomResponse }) => {
      roomResponse.data.owner = { id: 2, name: "Max Doe" };
      roomResponse.data.description = "<p>Test</p>";
      roomResponse.data.allow_membership = true;
    });

    test("join membership", async ({
      page,
      roomResponse,
      postRoomAuthApiMock,
      getRoomApiMock,
    }) => {
      roomResponse.data.authenticated = false;
      await page.goto("/rooms/abc-def-123");

      // Login with the access code
      await expect(page.getByTestId("room-access-overlay")).toBeVisible();
      await page.locator("#access-code").fill("123456789");
      roomResponse.data.authenticated = true;
      const loginRoomRequest = getRoomApiMock.waitForNextRequest();
      await page.getByTestId("room-login-button").click();
      await postRoomAuthApiMock.waitForRequest();
      await loginRoomRequest;

      const postRoomMembershipApiMock = await mockApiRequest(
        page,
        "POST",
        "rooms/abc-def-123/membership*",
        { status: 204, hold: true },
      );
      roomResponse.data.is_member = true;

      const joinButton = page.getByTestId("room-join-membership-button");
      await expect(joinButton).toBeVisible();
      await expect(page.getByTestId("room-end-membership-button")).toHaveCount(
        0,
      );
      const roomRequest = getRoomApiMock.waitForNextRequest();
      await joinButton.click();

      await test.step("checks disabled controls while loading", async () => {
        await expect(joinButton).toBeDisabled();
      });

      await postRoomMembershipApiMock.release();

      expectAuthToken(await postRoomMembershipApiMock.waitForRequest());
      expectNoAuthToken(await roomRequest);

      await expect(joinButton).toHaveCount(0);
      await expect(
        page.getByTestId("room-end-membership-button"),
      ).toBeVisible();
    });

    test("end membership", async ({
      page,
      roomResponse,
      postRoomAuthApiMock,
      getRoomApiMock,
    }) => {
      roomResponse.data.authenticated = false;
      await page.goto("/rooms/abc-def-123");

      // Login with the access code
      await expect(page.getByTestId("room-access-overlay")).toBeVisible();
      await page.locator("#access-code").fill("123456789");
      roomResponse.data.authenticated = true;
      const loginRoomRequest = getRoomApiMock.waitForNextRequest();
      await page.getByTestId("room-login-button").click();
      await postRoomAuthApiMock.waitForRequest();
      await loginRoomRequest;

      // join the room, afterwards the access code is not sent anymore
      const postRoomMembershipApiMock = await mockApiRequest(
        page,
        "POST",
        "rooms/abc-def-123/membership*",
        { status: 204 },
      );
      roomResponse.data.is_member = true;
      const memberRoomRequest = getRoomApiMock.waitForNextRequest();
      await page.getByTestId("room-join-membership-button").click();
      await postRoomMembershipApiMock.waitForRequest();
      await memberRoomRequest;
      await expect(
        page.getByTestId("room-end-membership-button"),
      ).toBeVisible();

      const deleteRoomMembershipApiMock = await mockApiRequest(
        page,
        "DELETE",
        "rooms/abc-def-123/membership*",
        { status: 204, hold: true },
      );
      roomResponse.data.is_member = false;
      roomResponse.data.authenticated = false;

      await page.getByTestId("room-end-membership-button").click();
      await expect(page.getByTestId("end-membership-dialog")).toBeVisible();
      const continueButton = page.getByTestId("dialog-continue-button");
      const roomRequest = getRoomApiMock.waitForNextRequest();
      await continueButton.click();

      await test.step("checks disabled controls while loading", async () => {
        await expect(continueButton).toBeDisabled();
      });

      await deleteRoomMembershipApiMock.release();

      expectNoAuthToken(await deleteRoomMembershipApiMock.waitForRequest());
      expectNoAuthToken(await roomRequest);

      await expect(page.getByTestId("room-access-overlay")).toBeVisible();
      await expect(page.locator("#access-code")).toHaveValue("123-456-789");

      // Check that no error message is shown even though room request returned authenticated false again
      await expect(page.locator(".p-toast-message")).toHaveCount(0);
    });

    test.describe("join membership errors", () => {
      test.beforeEach(async ({ page }) => {
        await page.goto("/rooms/abc-def-123");
        await expect(
          page.getByTestId("room-join-membership-button"),
        ).toBeVisible();
      });

      test("500 error shows failure feedback for member join", async ({
        page,
        roomResponse,
        postRoomAuthApiMock,
        getRoomApiMock,
      }) => {
        // use the access code flow to check that the token is sent
        roomResponse.data.authenticated = false;
        await page.reload();
        await expect(page.getByTestId("room-access-overlay")).toBeVisible();
        await page.locator("#access-code").fill("123456789");
        roomResponse.data.authenticated = true;
        const loginRoomRequest = getRoomApiMock.waitForNextRequest();
        await page.getByTestId("room-login-button").click();
        await postRoomAuthApiMock.waitForRequest();
        await loginRoomRequest;

        const postRoomMembershipApiMock = await mockApiRequest(
          page,
          "POST",
          "rooms/abc-def-123/membership*",
          { status: 500, json: { message: "Test join membership error" } },
        );
        await page.getByTestId("room-join-membership-button").click();

        expectAuthToken(await postRoomMembershipApiMock.waitForRequest());
        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test join membership error"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);
      });

      test("401 error restores the access-code prompt after membership authentication fails", async ({
        page,
        roomResponse,
        postRoomAuthApiMock,
        getRoomApiMock,
      }) => {
        roomResponse.data.authenticated = false;
        await page.reload();
        await expect(page.getByTestId("room-access-overlay")).toBeVisible();
        await page.locator("#access-code").fill("123456789");
        roomResponse.data.authenticated = true;
        const loginRoomRequest = getRoomApiMock.waitForNextRequest();
        await page.getByTestId("room-login-button").click();
        await postRoomAuthApiMock.waitForRequest();
        await loginRoomRequest;

        const postRoomMembershipApiMock = await mockApiRequest(
          page,
          "POST",
          "rooms/abc-def-123/membership*",
          unauthorized("invalid_auth_token"),
        );
        roomResponse.data.authenticated = false;
        const roomRequest = getRoomApiMock.waitForNextRequest();
        await page.getByTestId("room-join-membership-button").click();

        // access code is still set in the membership request, but reset in the following room request
        expectAuthToken(await postRoomMembershipApiMock.waitForRequest());
        expectNoAuthToken(await roomRequest);

        await expect(page.getByTestId("room-access-overlay")).toBeVisible();
        await expectToastAndClose(page, "rooms.flash.access_code_invalid");
        await expect(
          page.getByText("rooms.flash.access_code_invalid"),
        ).toBeVisible();

        // Login with the access code is possible again
        roomResponse.data.authenticated = true;
        const reloadedRoomRequest = getRoomApiMock.waitForNextRequest();
        await page.getByTestId("room-login-button").click();
        await postRoomAuthApiMock.waitForRequest(2);
        await reloadedRoomRequest;
        await expect(page.getByTestId("room-access-overlay")).toBeHidden();
      });

      test("403 error removes the join option", async ({
        page,
        roomResponse,
        getRoomApiMock,
      }) => {
        const postRoomMembershipApiMock = await mockApiRequest(
          page,
          "POST",
          "rooms/abc-def-123/membership*",
          forbidden(
            "Membership failed! Membership for this room is currently not available.",
          ),
        );
        roomResponse.data.allow_membership = false;
        const roomRequest = getRoomApiMock.waitForNextRequest();
        await page.getByTestId("room-join-membership-button").click();

        await postRoomMembershipApiMock.waitForRequest();
        await roomRequest;

        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Membership failed! Membership for this room is currently not available."}',
          'app.flash.server_error.error_code_{"statusCode":403}',
        ]);
        await expect(
          page.getByTestId("room-join-membership-button"),
        ).toHaveCount(0);
      });

      test("401 error restores the access-code prompt after a room action", async ({
        page,
        roomResponse,
        getRoomApiMock,
      }) => {
        const postRoomMembershipApiMock = await mockApiRequest(
          page,
          "POST",
          "rooms/abc-def-123/membership*",
          { status: 401 },
        );
        roomResponse.data = {
          ...readTestData("room.json").data,
          current_user: null,
          description: "<p>Test</p>",
        };
        const roomRequest = getRoomApiMock.waitForNextRequest();
        await page.getByTestId("room-join-membership-button").click();

        await postRoomMembershipApiMock.waitForRequest();
        await roomRequest;

        await expect(page).toHaveURL(
          (url) =>
            url.href.includes("/rooms/abc-def-123") &&
            !url.href.includes("/login"),
        );
        await expectToastAndClose(page, "app.flash.unauthenticated");
        await expect(page.getByText("auth.login").first()).toBeVisible();
      });

      test("404 error redirects to the room index after membership join", async ({
        page,
      }) => {
        const postRoomMembershipApiMock = await mockApiRequest(
          page,
          "POST",
          "rooms/abc-def-123/membership*",
          modelNotFound("room", ["abc-def-123"]),
        );
        await page.getByTestId("room-join-membership-button").click();

        await postRoomMembershipApiMock.waitForRequest();
        await expect(page).toHaveURL(
          (url) =>
            url.href.includes("/rooms") &&
            !url.href.includes("rooms/abc-def-123"),
        );
        await expectToastAndClose(page, [
          'app.flash.model_not_found.title_{"model":"app.model.room"}',
          'app.flash.model_not_found.details_{"ids":"abc-def-123"}',
        ]);
      });
    });

    test.describe("end membership errors", () => {
      test.beforeEach(async ({ page, roomResponse }) => {
        roomResponse.data.is_member = true;
        await page.goto("/rooms/abc-def-123");
        await page.getByTestId("room-end-membership-button").click();
        await expect(page.getByTestId("end-membership-dialog")).toBeVisible();
      });

      test("500 error shows failure feedback for membership end", async ({
        page,
      }) => {
        const deleteRoomMembershipApiMock = await mockApiRequest(
          page,
          "DELETE",
          "rooms/abc-def-123/membership*",
          { status: 500, json: { message: "Test end membership error" } },
        );
        await page.getByTestId("dialog-continue-button").click();

        expectNoAuthToken(await deleteRoomMembershipApiMock.waitForRequest());
        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test end membership error"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);

        // Close end membership dialog
        await expect(page.getByTestId("end-membership-dialog")).toBeVisible();
        await page.getByTestId("dialog-cancel-button").click();
        await expect(page.getByTestId("end-membership-dialog")).toBeHidden();
      });

      test("401 error restores the access-code prompt after a room action", async ({
        page,
        roomResponse,
        getRoomApiMock,
      }) => {
        const deleteRoomMembershipApiMock = await mockApiRequest(
          page,
          "DELETE",
          "rooms/abc-def-123/membership*",
          { status: 401 },
        );
        roomResponse.data = {
          ...readTestData("room.json").data,
          current_user: null,
          authenticated: false,
          allow_membership: true,
          description: "<p>Test</p>",
        };
        const roomRequest = getRoomApiMock.waitForNextRequest();
        await page.getByTestId("dialog-continue-button").click();

        expectNoAuthToken(await deleteRoomMembershipApiMock.waitForRequest());
        await roomRequest;

        await expect(page).toHaveURL(
          (url) =>
            url.href.includes("/rooms/abc-def-123") &&
            !url.href.includes("/login"),
        );
        await expectToastAndClose(page, "app.flash.unauthenticated");
        await expect(page.getByText("auth.login").first()).toBeVisible();

        // Check that access code overlay is shown
        await expect(page.getByTestId("room-access-overlay")).toBeVisible();
      });

      test("404 error redirects to the room index after membership removal", async ({
        page,
      }) => {
        const deleteRoomMembershipApiMock = await mockApiRequest(
          page,
          "DELETE",
          "rooms/abc-def-123/membership*",
          modelNotFound("room", ["abc-def-123"]),
        );
        await page.getByTestId("dialog-continue-button").click();

        await deleteRoomMembershipApiMock.waitForRequest();
        await expect(page).toHaveURL(
          (url) =>
            url.href.includes("/rooms") &&
            !url.href.includes("rooms/abc-def-123"),
        );
        await expectToastAndClose(page, [
          'app.flash.model_not_found.title_{"model":"app.model.room"}',
          'app.flash.model_not_found.details_{"ids":"abc-def-123"}',
        ]);
      });
    });
  });

  test.describe("favorites button", () => {
    test.beforeEach(async ({ roomResponse }) => {
      roomResponse.data.owner = { id: 2, name: "Max Doe" };
      roomResponse.data.description = "<p>Test</p>";
      roomResponse.data.allow_membership = true;
    });

    test("add room to favorites", async ({
      page,
      roomResponse,
      getRoomApiMock,
    }) => {
      await page.goto("/rooms/abc-def-123");
      await getRoomApiMock.waitForRequest();

      const postRoomFavoritesApiMock = await mockApiRequest(
        page,
        "POST",
        "rooms/abc-def-123/favorites*",
        { status: 204, hold: true },
      );
      roomResponse.data.is_favorite = true;

      const button = page.getByTestId("room-favorites-button");
      await expect(button).toHaveAttribute(
        "aria-label",
        'rooms.favorites.add_for_{"room":"Meeting One"}',
      );
      const roomRequest = getRoomApiMock.waitForNextRequest();
      await button.click();

      await test.step("checks disabled controls while loading", async () => {
        await expect(button).toBeDisabled();
      });

      await postRoomFavoritesApiMock.release();

      await postRoomFavoritesApiMock.waitForRequest();
      await roomRequest;

      await expect(button).toHaveAttribute(
        "aria-label",
        'rooms.favorites.remove_for_{"room":"Meeting One"}',
      );
    });

    test("remove room from favorites", async ({
      page,
      roomResponse,
      getRoomApiMock,
    }) => {
      roomResponse.data.is_favorite = true;
      await page.goto("/rooms/abc-def-123");
      await getRoomApiMock.waitForRequest();

      const deleteRoomFavoritesApiMock = await mockApiRequest(
        page,
        "DELETE",
        "rooms/abc-def-123/favorites*",
        { status: 204, hold: true },
      );
      roomResponse.data.is_favorite = false;

      const button = page.getByTestId("room-favorites-button");
      await expect(button).toHaveAttribute(
        "aria-label",
        'rooms.favorites.remove_for_{"room":"Meeting One"}',
      );
      const roomRequest = getRoomApiMock.waitForNextRequest();
      await button.click();

      await test.step("checks disabled controls while loading", async () => {
        await expect(button).toBeDisabled();
      });

      await deleteRoomFavoritesApiMock.release();

      await deleteRoomFavoritesApiMock.waitForRequest();
      await roomRequest;

      await expect(button).toHaveAttribute(
        "aria-label",
        'rooms.favorites.add_for_{"room":"Meeting One"}',
      );
    });

    test.describe("errors when adding", () => {
      test.beforeEach(async ({ page }) => {
        await page.goto("/rooms/abc-def-123");
        await expect(page.getByTestId("room-favorites-button")).toHaveAttribute(
          "aria-label",
          'rooms.favorites.add_for_{"room":"Meeting One"}',
        );
      });

      test("500 error shows failure feedback for favorite addition", async ({
        page,
        getRoomApiMock,
      }) => {
        const postRoomFavoritesApiMock = await mockApiRequest(
          page,
          "POST",
          "rooms/abc-def-123/favorites*",
          { status: 500, json: { message: "Test add favorite error" } },
        );
        const roomRequest = getRoomApiMock.waitForNextRequest();
        await page.getByTestId("room-favorites-button").click();

        await postRoomFavoritesApiMock.waitForRequest();
        await roomRequest;

        // Check that error message is shown and button stayed the same
        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test add favorite error"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);
        await expect(page.getByTestId("room-favorites-button")).toHaveAttribute(
          "aria-label",
          'rooms.favorites.add_for_{"room":"Meeting One"}',
        );
      });

      test("401 error restores the access-code prompt after a room action", async ({
        page,
        roomResponse,
        getRoomApiMock,
      }) => {
        const postRoomFavoritesApiMock = await mockApiRequest(
          page,
          "POST",
          "rooms/abc-def-123/favorites*",
          { status: 401 },
        );
        roomResponse.data = {
          ...readTestData("room.json").data,
          current_user: null,
          description: "<p>Test</p>",
        };
        const roomRequest = getRoomApiMock.waitForNextRequest();
        await page.getByTestId("room-favorites-button").click();

        await postRoomFavoritesApiMock.waitForRequest();
        await roomRequest;

        await expect(page).toHaveURL(
          (url) =>
            url.href.includes("/rooms/abc-def-123") &&
            !url.href.includes("/login"),
        );
        await expectToastAndClose(page, "app.flash.unauthenticated");
        await expect(page.getByText("auth.login").first()).toBeVisible();
      });

      test("404 error redirects to the room index after a favorite update", async ({
        page,
      }) => {
        const postRoomFavoritesApiMock = await mockApiRequest(
          page,
          "POST",
          "rooms/abc-def-123/favorites*",
          modelNotFound("room", ["abc-def-123"]),
        );
        await page.getByTestId("room-favorites-button").click();

        await postRoomFavoritesApiMock.waitForRequest();
        await expect(page).toHaveURL(
          (url) =>
            url.href.includes("/rooms") &&
            !url.href.includes("rooms/abc-def-123"),
        );
        await expectToastAndClose(page, [
          'app.flash.model_not_found.title_{"model":"app.model.room"}',
          'app.flash.model_not_found.details_{"ids":"abc-def-123"}',
        ]);
      });
    });

    test.describe("errors when removing", () => {
      test.beforeEach(async ({ page, roomResponse }) => {
        roomResponse.data.is_favorite = true;
        await page.goto("/rooms/abc-def-123");
        await expect(page.getByTestId("room-favorites-button")).toHaveAttribute(
          "aria-label",
          'rooms.favorites.remove_for_{"room":"Meeting One"}',
        );
      });

      test("500 error shows failure feedback for favorite removal", async ({
        page,
        getRoomApiMock,
      }) => {
        const deleteRoomFavoritesApiMock = await mockApiRequest(
          page,
          "DELETE",
          "rooms/abc-def-123/favorites*",
          { status: 500, json: { message: "Test remove favorite error" } },
        );
        const roomRequest = getRoomApiMock.waitForNextRequest();
        await page.getByTestId("room-favorites-button").click();

        await deleteRoomFavoritesApiMock.waitForRequest();
        await roomRequest;

        // Check that error message is shown and button stayed the same
        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test remove favorite error"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);
        await expect(page.getByTestId("room-favorites-button")).toHaveAttribute(
          "aria-label",
          'rooms.favorites.remove_for_{"room":"Meeting One"}',
        );
      });

      test("401 error restores the access-code prompt after a room action", async ({
        page,
        roomResponse,
        getRoomApiMock,
      }) => {
        const deleteRoomFavoritesApiMock = await mockApiRequest(
          page,
          "DELETE",
          "rooms/abc-def-123/favorites*",
          { status: 401 },
        );
        roomResponse.data = {
          ...readTestData("room.json").data,
          current_user: null,
          authenticated: false,
          allow_membership: true,
          description: "<p>Test</p>",
        };
        const roomRequest = getRoomApiMock.waitForNextRequest();
        await page.getByTestId("room-favorites-button").click();

        await deleteRoomFavoritesApiMock.waitForRequest();
        await roomRequest;

        await expect(page).toHaveURL(
          (url) =>
            url.href.includes("/rooms/abc-def-123") &&
            !url.href.includes("/login"),
        );
        await expectToastAndClose(page, "app.flash.unauthenticated");
        await expect(page.getByText("auth.login").first()).toBeVisible();

        // Check that access code overlay is shown
        await expect(page.getByTestId("room-access-overlay")).toBeVisible();
      });

      test("404 error redirects to the room index after a favorite update", async ({
        page,
      }) => {
        const deleteRoomFavoritesApiMock = await mockApiRequest(
          page,
          "DELETE",
          "rooms/abc-def-123/favorites*",
          modelNotFound("room", ["abc-def-123"]),
        );
        await page.getByTestId("room-favorites-button").click();

        await deleteRoomFavoritesApiMock.waitForRequest();
        await expect(page).toHaveURL(
          (url) =>
            url.href.includes("/rooms") &&
            !url.href.includes("rooms/abc-def-123"),
        );
        await expectToastAndClose(page, [
          'app.flash.model_not_found.title_{"model":"app.model.room"}',
          'app.flash.model_not_found.details_{"ids":"abc-def-123"}',
        ]);
      });
    });
  });

  test("403 error rejects a guest's room visit and shows the access restriction", async ({
    page,
    getRoomApiMock,
  }) => {
    getRoomApiMock.respondWith(forbidden("guests_not_allowed"));
    await page.goto("/rooms/abc-def-123");

    // Check that the error message is shown
    await expect(
      page.getByText("rooms.only_used_by_authenticated_users").first(),
    ).toBeVisible();

    // Get login button and check if redirect is correctly set
    await expect(
      page.locator('a[data-test="login-room-button"]'),
    ).toHaveAttribute("href", "/login?redirect=/rooms/abc-def-123");
  });

  test.describe("visit with general error", () => {
    test.beforeEach(async ({ page, getRoomApiMock }) => {
      getRoomApiMock.respondWith(serverError());
      await page.goto("/rooms/abc-def-123");
      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);
    });

    test("shows the overlay and recovers on retry", async ({
      page,
      roomResponse,
      getRoomApiMock,
    }) => {
      await test.step("shows the error state", async () => {
        await expect(page.getByTestId("no-room-overlay")).toBeVisible();
      });

      await expect(page.getByTestId("no-room-overlay")).toBeVisible();

      const getRoomRequestsAfterChange = getRoomApiMock.respondWith({
        status: 200,
        json: roomResponse,
      });
      const reloadButton = page.getByTestId("reload-button").first();
      await expect(reloadButton).toHaveText("app.reload");
      await reloadButton.click();

      await getRoomRequestsAfterChange.waitForRequest();
      await expect(page.getByText("Meeting One").first()).toBeVisible();

      // Check that overlay is hidden
      await expect(page.getByTestId("no-room-overlay")).toHaveCount(0);
    });
  });

  test("404 error returns logged-in visitors to the room index", async ({
    page,
    getRoomApiMock,
  }) => {
    getRoomApiMock.respondWith(modelNotFound("room", ["abc-def-123"]));

    await page.goto("/rooms/abc-def-123");

    // Check redirect to room index page
    await expect(page).toHaveURL(
      (url) =>
        url.href.includes("/rooms") && !url.href.includes("rooms/abc-def-123"),
    );
    await expectToastAndClose(page, [
      'app.flash.model_not_found.title_{"model":"app.model.room"}',
      'app.flash.model_not_found.details_{"ids":"abc-def-123"}',
    ]);
  });

  test.describe("as guest", () => {
    test.use({ authenticated: false });

    test("404 page is shown to guests", async ({ page, getRoomApiMock }) => {
      getRoomApiMock.respondWith(modelNotFound("room", ["abc-def-123"]));

      await page.goto("/rooms/abc-def-123");

      // Check redirect to 404 page
      await expect(page).toHaveURL(
        (url) =>
          url.href.includes("/404") && !url.href.includes("/rooms/abc-def-123"),
      );
      await expectToastAndClose(page, [
        'app.flash.model_not_found.title_{"model":"app.model.room"}',
        'app.flash.model_not_found.details_{"ids":"abc-def-123"}',
      ]);
    });

    test("auto-reload", async ({
      page,
      configResponse,
      roomResponse,
      getRoomApiMock,
    }) => {
      configResponse.data.room.refresh_rate = 60;
      roomResponse.data.allow_membership = true;
      roomResponse.data.current_user = null;

      await page.clock.install();
      await page.goto("/rooms/abc-def-123");
      await getRoomApiMock.waitForRequest();
      await expect(page.getByText("Meeting One").first()).toBeVisible();

      // Wait more than 60 seconds (due to reload randomness) for a auto-reload
      await page.clock.runFor(100000);
      await expect.poll(() => getRoomApiMock.requests.length).toBe(2);
    });

    test("403 error stops automatic room reload", async ({
      page,
      configResponse,
      getRoomApiMock,
    }) => {
      configResponse.data.room.refresh_rate = 60;
      const getRoomRequestsAfterChange = getRoomApiMock.respondWith(
        forbidden("guests_not_allowed"),
      );

      await page.clock.install();
      await page.goto("/rooms/abc-def-123");
      await getRoomRequestsAfterChange.waitForRequest();

      // Check that the error message is shown
      await expect(
        page.getByText("rooms.only_used_by_authenticated_users").first(),
      ).toBeVisible();

      // Wait more than 60 seconds (due to reload randomness) for no auto-reload
      await page.clock.runFor(100000);
      expect(getRoomRequestsAfterChange.requests).toHaveLength(1);
    });

    test.describe("reload with errors", () => {
      test.beforeEach(async ({ page, roomResponse }) => {
        roomResponse.data.allow_membership = true;
        roomResponse.data.current_user = null;
        await page.goto("/rooms/abc-def-123");
        await expect(page.getByText("Meeting One").first()).toBeVisible();
      });

      test("500 error shows failure feedback while reloading the room", async ({
        page,
        getRoomApiMock,
      }) => {
        const getRoomRequestsAfterChange =
          getRoomApiMock.respondWith(serverError());
        await page.getByTestId("reload-room-button").click();

        await getRoomRequestsAfterChange.waitForRequest();
        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);
      });

      test("403 error shows the guest-access restriction on room reload", async ({
        page,
        getRoomApiMock,
      }) => {
        const getRoomRequestsAfterChange = getRoomApiMock.respondWith(
          forbidden("guests_not_allowed"),
        );
        await page.getByTestId("reload-room-button").click();

        await getRoomRequestsAfterChange.waitForRequest();
        await expect(
          page.getByText("rooms.only_used_by_authenticated_users").first(),
        ).toBeVisible();
      });

      test("404 page is shown on room reload", async ({
        page,
        getRoomApiMock,
      }) => {
        const getRoomRequestsAfterChange = getRoomApiMock.respondWith(
          modelNotFound("room", ["abc-def-123"]),
        );
        await page.getByTestId("reload-room-button").click();

        await getRoomRequestsAfterChange.waitForRequest();

        // Check redirect to 404 page worked
        await expect(page).toHaveURL(
          (url) =>
            url.href.includes("/404") &&
            !url.href.includes("/rooms/abc-def-123"),
        );
        await expectToastAndClose(page, [
          'app.flash.model_not_found.title_{"model":"app.model.room"}',
          'app.flash.model_not_found.details_{"ids":"abc-def-123"}',
        ]);
      });
    });

    test("displays meeting ended reason", async ({
      page,
      roomResponse,
      getRoomApiMock,
    }) => {
      roomResponse.data.allow_membership = true;
      roomResponse.data.current_user = null;

      await page.goto("/rooms/abc-def-123?reason=Meeting+ended+by+John+Doe");
      await getRoomApiMock.waitForRequest();

      // Reason message should be shown
      const reason = page.getByTestId("room-meeting-ended-reason");
      await expect(reason).toBeVisible();
      await expect(reason).toHaveText("Meeting ended by John Doe");

      // Close reason message
      await reason.getByRole("button").click();

      // Check that reason message is removed
      await expect(reason).toHaveCount(0);

      // Check reason message is removed from URL
      await expect(page).toHaveURL((url) => !url.href.includes("reason"));
    });

    test("displays bbb error messages", async ({
      page,
      roomResponse,
      getRoomApiMock,
      getLocaleEnApiMock,
    }) => {
      roomResponse.data.allow_membership = true;
      roomResponse.data.current_user = null;

      const locale = readTestData("en.json");
      locale.data = {
        rooms: {
          bbb_error_message: {
            guestDeniedAccess: "Guest access denied",
            maxParticipantsReached: "Maximum participants reached",
          },
        },
      };
      getLocaleEnApiMock.respondWith({ json: locale });

      // Simulate BBB errors
      const errors = encodeURIComponent(
        JSON.stringify([
          { key: "guestDeniedAccess" },
          { key: "maxParticipantsReached" },
          { key: "unknown_error" },
        ]),
      );
      await page.goto(`/rooms/abc-def-123?errors=${errors}`);
      await getRoomApiMock.waitForRequest();

      // Check only two error messages are shown
      const bbbErrors = page.getByTestId("room-meeting-bbb-error");
      await expect(bbbErrors).toHaveCount(2);
      await expect(bbbErrors.nth(0)).toContainText("Guest access denied");
      await expect(bbbErrors.nth(1)).toContainText(
        "Maximum participants reached",
      );

      // Close first error message
      await bbbErrors.nth(0).getByRole("button").click();

      // Check only one error message is shown
      await expect(bbbErrors).toHaveCount(1);
      await expect(bbbErrors.nth(0)).toContainText(
        "Maximum participants reached",
      );

      // Check url is updated (closed and invalid error removed)
      await expect(page).toHaveURL((url) =>
        url.href.includes("[{%22key%22:%22maxParticipantsReached%22}]"),
      );

      // Close last error message
      await bbbErrors.nth(0).getByRole("button").click();

      // Check no error messages are shown
      await expect(bbbErrors).toHaveCount(0);

      // Check url is updated (no errors)
      await expect(page).toHaveURL((url) => !url.href.includes("errors"));
    });
  });

  test.describe("reload with room not found as authenticated user", () => {
    test("404 error redirects to the room index after the authenticated room reload fails", async ({
      page,
      roomResponse,
      getRoomApiMock,
    }) => {
      roomResponse.data.allow_membership = true;
      await page.goto("/rooms/abc-def-123");
      await expect(page.getByText("Meeting One").first()).toBeVisible();

      const getRoomRequestsAfterChange = getRoomApiMock.respondWith(
        modelNotFound("room", ["abc-def-123"]),
      );
      await page.getByTestId("reload-room-button").click();

      await getRoomRequestsAfterChange.waitForRequest();

      // Check redirect to room index page worked
      await expect(page).toHaveURL(
        (url) =>
          url.href.includes("/rooms") &&
          !url.href.includes("rooms/abc-def-123"),
      );
      await expectToastAndClose(page, [
        'app.flash.model_not_found.title_{"model":"app.model.room"}',
        'app.flash.model_not_found.details_{"ids":"abc-def-123"}',
      ]);
    });
  });

  test("hide room owner if not provided", async ({ page, roomResponse }) => {
    delete roomResponse.data.owner;

    await page.goto("/rooms/abc-def-123");

    // room itself will be loaded
    await expect(page.getByText("Meeting One").first()).toBeVisible();

    // room should not contain owner name
    await expect(page.getByText("John Doe")).toHaveCount(0);
  });
});
