import { test as roomFileControllerTest } from "../support/fixtures/roomFileController.js";
import { mergeTests } from "@playwright/test";
import { test as roomControllerTest } from "../support/fixtures/roomController.js";
import { test as participantNameCheckTest } from "../support/fixtures/participantNameCheck.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";

import { setValidRememberedParticipantName } from "../support/room.js";
import {
  getRequestQuery,
  validationErrors,
  serverError,
} from "../support/api.js";

const test = mergeTests(
  roomControllerTest,
  participantNameCheckTest,
  roomFileControllerTest,
);

test.use({ roomFilesFixtureName: "roomFilesNoDetails.json" });

test.describe("Rooms View access participant name", () => {
  test.describe("participant name errors (guest)", () => {
    test.beforeEach(async ({ roomResponse }) => {
      roomResponse.data.allow_membership = true;
      roomResponse.data.current_user = null;
    });

    test("shows participant name field without access code field", async ({
      page,
    }) => {
      await page.goto("/rooms/abc-def-123");

      await expect(page).toHaveTitle("Meeting One - PILOS Test");
      await expect(page.getByTestId("room-access-overlay")).toBeVisible();
      await expect(page.getByTestId("participant-name-field")).toBeVisible();
      await expect(
        page
          .getByTestId("participant-name-field")
          .getByText("rooms.first_and_lastname"),
      ).toBeVisible();
      await expect(
        page.getByTestId("participant-name-field").locator("#participant-name"),
      ).toBeVisible();
      await expect(
        page.getByTestId("participant-name-field").locator("#participant-name"),
      ).toHaveValue("");
      await expect(
        page
          .getByTestId("participant-name-field")
          .getByText("rooms.remember_participant_name"),
      ).toBeVisible();
      await expect(
        page
          .getByTestId("participant-name-field")
          .locator("#remember-participant-name"),
      ).not.toBeChecked();

      await expect(page.getByTestId("room-login-button")).toHaveText(
        "rooms.continue_as_guest",
      );
      await expect(page.getByTestId("access-code-field")).toHaveCount(0);
    });

    test("422 error marks an invalid participant name with field feedback", async ({
      page,
      postParticipantNameCheckApiMock,
    }) => {
      const postParticipantNameCheckRequestsAfterChange =
        postParticipantNameCheckApiMock.respondWith(
          validationErrors({
            name: [
              'Name contains the following non-permitted characters: <>";',
            ],
          }),
        );

      await page.goto("/rooms/abc-def-123");

      await page
        .locator("#participant-name")
        .fill('<script>alert("HI");</script>');
      await page.getByTestId("room-login-button").click();

      const request =
        await postParticipantNameCheckRequestsAfterChange.waitForRequest();
      expect(request.postDataJSON()).toEqual({
        name: '<script>alert("HI");</script>',
      });

      await expect(page.getByTestId("room-access-overlay")).toBeVisible();
      await expect(
        page
          .getByTestId("participant-name-field")
          .getByText(
            'Name contains the following non-permitted characters: <>";',
          ),
      ).toBeVisible();
    });

    test("500 error shows a toast for the participant-name check", async ({
      page,
      postParticipantNameCheckApiMock,
    }) => {
      const postParticipantNameCheckRequestsAfterChange =
        postParticipantNameCheckApiMock.respondWith(serverError());

      await page.goto("/rooms/abc-def-123");

      await page.locator("#participant-name").fill("Laura Rivera");
      await page.getByTestId("room-login-button").click();

      const request =
        await postParticipantNameCheckRequestsAfterChange.waitForRequest();
      expect(request.postDataJSON()).toEqual({ name: "Laura Rivera" });

      await expect(page.getByTestId("room-access-overlay")).toBeVisible();
      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);
    });

    test("shows participant name and access code field if the room requires an access code", async ({
      page,
      roomResponse,
    }) => {
      roomResponse.data.authenticated = false;
      await page.goto("/rooms/abc-def-123");

      await expect(page).toHaveTitle("Meeting One - PILOS Test");
      await expect(page.getByTestId("room-access-overlay")).toBeVisible();
      await expect(page.getByTestId("participant-name-field")).toBeVisible();
      await expect(
        page
          .getByTestId("participant-name-field")
          .getByText("rooms.first_and_lastname"),
      ).toBeVisible();
      await expect(
        page.getByTestId("participant-name-field").locator("#participant-name"),
      ).toBeVisible();
      await expect(
        page.getByTestId("participant-name-field").locator("#participant-name"),
      ).toHaveValue("");
      await expect(
        page
          .getByTestId("participant-name-field")
          .getByText("rooms.remember_participant_name"),
      ).toBeVisible();
      await expect(
        page
          .getByTestId("participant-name-field")
          .locator("#remember-participant-name"),
      ).not.toBeChecked();

      await expect(page.getByTestId("room-login-button")).toHaveText(
        "rooms.continue_as_guest",
      );
      await expect(page.getByTestId("access-code-field")).toBeVisible();
    });

    test("422 error omits the access code and shows name feedback for rooms that require a code", async ({
      page,
      roomResponse,
      postParticipantNameCheckApiMock,
      postRoomAuthApiMock,
    }) => {
      roomResponse.data.authenticated = false;
      const postParticipantNameCheckRequestsAfterChange =
        postParticipantNameCheckApiMock.respondWith(
          validationErrors({
            name: [
              'Name contains the following non-permitted characters: <>";',
            ],
          }),
        );

      const postRoomAuthRequestsAfterChange = postRoomAuthApiMock.respondWith(
        validationErrors(
          { access_code: ["The Access code field is required."] },
          "The Access code field is required.",
        ),
      );

      await page.goto("/rooms/abc-def-123");
      await expect(page.getByTestId("access-code-field")).toBeVisible();

      await page
        .locator("#participant-name")
        .fill('<script>alert("HI");</script>');
      await page.getByTestId("room-login-button").click();

      const request =
        await postParticipantNameCheckRequestsAfterChange.waitForRequest();
      expect(request.postDataJSON()).toEqual({
        name: '<script>alert("HI");</script>',
      });

      await expect(page.getByTestId("room-access-overlay")).toBeVisible();
      await expect(
        page
          .getByTestId("participant-name-field")
          .getByText(
            'Name contains the following non-permitted characters: <>";',
          ),
      ).toBeVisible();

      // room auth request was not sent and the access code error is not shown
      expect(postRoomAuthRequestsAfterChange.requests).toHaveLength(0);
      await expect(
        page
          .getByTestId("access-code-field")
          .getByText("The Access code field is required."),
      ).toHaveCount(0);
    });
  });

  test.describe("remembered participant name (guest)", () => {
    test("422 error clears an invalid remembered name and shows validation feedback", async ({
      page,
      roomResponse,
      postParticipantNameCheckApiMock,
    }) => {
      await page.addInitScript(() => {
        window.localStorage.setItem(
          "pilos_guest_name",
          '<script>alert("HI");</script>',
        );
      });
      roomResponse.data.allow_membership = true;
      roomResponse.data.current_user = null;
      roomResponse.data.authenticated = false;
      const postParticipantNameCheckRequestsAfterChange =
        postParticipantNameCheckApiMock.respondWith(
          validationErrors({
            name: [
              'Name contains the following non-permitted characters: <>";',
            ],
          }),
        );

      await page.goto("/rooms/abc-def-123");

      const request =
        await postParticipantNameCheckRequestsAfterChange.waitForRequest();
      expect(request.postDataJSON()).toEqual({
        name: '<script>alert("HI");</script>',
      });

      await expect(page.getByTestId("room-access-overlay")).toBeVisible();
      await expect(
        page.getByTestId("participant-name-field").locator("#participant-name"),
      ).toHaveValue('<script>alert("HI");</script>');
      await expect(
        page
          .getByTestId("participant-name-field")
          .getByText(
            'Name contains the following non-permitted characters: <>";',
          ),
      ).toBeVisible();

      await expect
        .poll(() =>
          page.evaluate(() => window.localStorage.getItem("pilos_guest_name")),
        )
        .toBe(null);
    });

    test("422 error ignores the URL access code for an invalid remembered name", async ({
      page,
      roomResponse,
      getRoomApiMock,
      postRoomAuthApiMock,
      postParticipantNameCheckApiMock,
    }) => {
      // Seed the name only for the first load, the hash change reloads the page
      await page.addInitScript(() => {
        if (!window.sessionStorage.getItem("seeded")) {
          window.sessionStorage.setItem("seeded", "1");
          window.localStorage.setItem(
            "pilos_guest_name",
            '<script>alert("HI");</script>',
          );
        }
      });
      roomResponse.data.allow_membership = true;
      roomResponse.data.current_user = null;
      roomResponse.data.authenticated = false;
      postParticipantNameCheckApiMock.respondWith(
        validationErrors({
          name: ['Name contains the following non-permitted characters: <>";'],
        }),
      );

      await page.goto("/rooms/abc-def-123");
      await expect(
        page
          .getByTestId("participant-name-field")
          .getByText(
            'Name contains the following non-permitted characters: <>";',
          ),
      ).toBeVisible();
      await expect
        .poll(() =>
          page.evaluate(() => window.localStorage.getItem("pilos_guest_name")),
        )
        .toBe(null);

      const roomRequestsBefore = getRoomApiMock.requests.length;

      // Reinitialize with an access code
      await page.evaluate(() => {
        window.location.hash = "accessCode=123456789";
      });

      await getRoomApiMock.waitForRequest(roomRequestsBefore + 1);
      await expect(page.getByTestId("room-access-overlay")).toBeVisible();
      await expect(page.locator("#participant-name")).toHaveValue("");
      await expect(page.locator("#access-code")).toHaveValue("123-456-789");
      expect(postRoomAuthApiMock.requests).toHaveLength(0);
    });

    test("500 error preserves a valid remembered name during the participant-name check", async ({
      page,
      roomResponse,
      postParticipantNameCheckApiMock,
    }) => {
      await page.addInitScript(() => {
        window.localStorage.setItem("pilos_guest_name", "Laura Rivera");
      });
      roomResponse.data.allow_membership = true;
      roomResponse.data.current_user = null;
      roomResponse.data.authenticated = false;
      const postParticipantNameCheckRequestsAfterChange =
        postParticipantNameCheckApiMock.respondWith(serverError());

      await page.goto("/rooms/abc-def-123");

      const request =
        await postParticipantNameCheckRequestsAfterChange.waitForRequest();
      expect(request.postDataJSON()).toEqual({ name: "Laura Rivera" });

      await expect(page.getByTestId("room-access-overlay")).toBeVisible();
      await expect(
        page.getByTestId("participant-name-field").locator("#participant-name"),
      ).toHaveValue("Laura Rivera");
      await expect
        .poll(() =>
          page.evaluate(() => window.localStorage.getItem("pilos_guest_name")),
        )
        .toBe("Laura Rivera");

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);
    });

    test("logs in with the remembered participant name and the access code from the url", async ({
      page,
      roomResponse,
      getRoomApiMock,
      postParticipantNameCheckApiMock,
      postRoomAuthApiMock,
    }) => {
      await page.addInitScript(() => {
        window.localStorage.setItem("pilos_guest_name", "Laura Rivera");
      });
      roomResponse.data.allow_membership = true;
      roomResponse.data.current_user = null;
      // The room is authenticated as soon as the request carries the room auth token
      getRoomApiMock.respondWith((request) => {
        roomResponse.data.authenticated =
          "room_auth_token" in getRequestQuery(request);
        return { json: roomResponse };
      });

      await page.goto("/rooms/abc-def-123#accessCode=123456789");

      await expect(postParticipantNameCheckApiMock).toHaveReceivedRequest({
        json: {
          name: "Laura Rivera",
        },
      });
      await expect(postRoomAuthApiMock).toHaveReceivedRequest({
        json: {
          access_code: "123456789",
          type: 0,
        },
      });

      await expect(page.getByTestId("room-access-overlay")).toBeHidden();
      await expect(
        page.getByText("rooms.name_in_video_conference"),
      ).toBeVisible();
      await expect(page.getByText("Laura Rivera")).toBeVisible();

      const authenticatedRequest = getRoomApiMock.requests.find(
        (request) => "room_auth_token" in getRequestQuery(request),
      );
      expect(getRequestQuery(authenticatedRequest)).toMatchObject({
        room_auth_token: "roomAuthToken",
        room_auth_token_type: "0",
      });
    });

    test.describe("after logout", () => {
      test.use({ authenticated: true });

      test("asks for the access code and restores the remembered participant name", async ({
        page,
        roomResponse,
        getRoomApiMock,
        postParticipantNameCheckApiMock,
      }) => {
        await page.addInitScript(() => {
          window.localStorage.setItem("pilos_guest_name", "Laura Rivera");
        });
        await page.goto("/rooms/abc-def-123");
        await expect(page.getByTestId("reload-room-button")).toBeVisible();

        const postParticipantNameCheckRequestsAfterChange =
          postParticipantNameCheckApiMock.respondWith({
            status: 204,
            hold: true,
          });
        roomResponse.data.allow_membership = true;
        roomResponse.data.current_user = null;
        roomResponse.data.authenticated = false;

        await page.getByTestId("reload-room-button").click();
        await getRoomApiMock.waitForRequest(2);

        await expectToastAndClose(page, "rooms.require_access_code");

        await expect(page.getByTestId("room-access-overlay")).toBeVisible();
        const name = page.locator("#participant-name");
        await expect(name).toHaveValue("");
        await expect(name).toBeDisabled();

        await postParticipantNameCheckApiMock.release();

        await expect(
          postParticipantNameCheckRequestsAfterChange,
        ).toHaveReceivedRequest({
          json: {
            name: "Laura Rivera",
          },
        });
        await expect(name).toHaveValue("Laura Rivera");
        await expect(name).toBeEnabled();
        await expect(page.locator("#remember-participant-name")).toBeChecked();
        await expect(page.getByTestId("access-code-field")).toBeVisible();
      });
    });
  });

  test.describe("change participant name (guest)", () => {
    test.beforeEach(async ({ page, roomResponse }) => {
      roomResponse.data.allow_membership = true;
      roomResponse.data.current_user = null;
      await page.goto("/rooms/abc-def-123");

      await expect(page).toHaveTitle("Meeting One - PILOS Test");
      await expect(page.getByTestId("room-access-overlay")).toBeVisible();

      await page.locator("#participant-name").fill("Laura Rivera");
    });

    test("shows loading state while the participant name is checked", async ({
      page,
      postParticipantNameCheckApiMock,
    }) => {
      const postParticipantNameCheckRequestsAfterChange =
        postParticipantNameCheckApiMock.respondWith({
          status: 204,
          hold: true,
        });

      await expect(page.getByTestId("room-login-button")).toHaveText(
        "rooms.continue_as_guest",
      );
      await page.getByTestId("room-login-button").click();

      const overlay = page.getByTestId("room-access-overlay");
      await expect(overlay).toBeVisible();
      await expect(overlay.getByTestId("room-login-button")).toBeDisabled();

      await postParticipantNameCheckApiMock.release();
      await postParticipantNameCheckRequestsAfterChange.waitForRequest();

      await expect(overlay).toBeHidden();
    });

    test.describe("after login", () => {
      test.beforeEach(async ({ page, postParticipantNameCheckApiMock }) => {
        await page.getByTestId("room-login-button").click();
        await postParticipantNameCheckApiMock.waitForRequest();
        await expect(page.getByTestId("room-access-overlay")).toBeHidden();
      });

      test("shows the room with the participant name without remembering it", async ({
        page,
      }) => {
        await expect(page.getByTestId("room-access-overlay")).toBeHidden();
        await expect(page.getByText("Meeting One")).toBeVisible();
        await expect(page.getByText("John Doe")).toBeVisible();
        await expect(
          page.getByText("rooms.index.room_component.never_started"),
        ).toBeVisible();
        await expect(
          page.getByText("rooms.name_in_video_conference"),
        ).toBeVisible();
        await expect(page.getByText("Laura Rivera")).toBeVisible();
        await expect(
          page.getByTestId("change-participant-name-button"),
        ).toBeVisible();

        await expect
          .poll(() =>
            page.evaluate(() =>
              window.localStorage.getItem("pilos_guest_name"),
            ),
          )
          .toBe(null);

        await expect(
          page.getByTestId("room-change-participant-name-dialog"),
        ).toHaveCount(0);
      });

      test("opens the change participant name dialog", async ({ page }) => {
        await expect(
          page.getByTestId("change-participant-name-button"),
        ).toHaveText("rooms.change_participant_name");
        await page.getByTestId("change-participant-name-button").click();

        const dialog = page.getByTestId("room-change-participant-name-dialog");
        await expect(dialog).toBeVisible();
        await expect(dialog).toContainText("rooms.change_participant_name");
        await expect(
          dialog.getByTestId("participant-name-field"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .getByText("rooms.first_and_lastname"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .locator("#participant-name"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .locator("#participant-name"),
        ).toHaveValue("Laura Rivera");
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .getByText("rooms.remember_participant_name"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .locator("#remember-participant-name"),
        ).not.toBeChecked();

        await expect(dialog.getByTestId("dialog-cancel-button")).toBeVisible();
        await expect(dialog.getByTestId("dialog-cancel-button")).toHaveText(
          "app.cancel",
        );
        await expect(dialog.getByTestId("dialog-save-button")).toBeVisible();
        await expect(dialog.getByTestId("dialog-save-button")).toHaveText(
          "app.save",
        );
      });

      test("keeps the participant name if the dialog is cancelled", async ({
        page,
      }) => {
        await page.getByTestId("change-participant-name-button").click();

        const dialog = page.getByTestId("room-change-participant-name-dialog");
        await dialog.locator("#participant-name").fill("Max Doe");
        await dialog.getByTestId("dialog-cancel-button").click();

        await expect(dialog).toBeHidden();
        await expect(
          page.getByText("rooms.name_in_video_conference"),
        ).toBeVisible();
        await expect(page.getByText("Laura Rivera")).toBeVisible();
        await expect
          .poll(() =>
            page.evaluate(() =>
              window.localStorage.getItem("pilos_guest_name"),
            ),
          )
          .toBe(null);

        // The changed value is discarded
        await page.getByTestId("change-participant-name-button").click();
        await expect(dialog.locator("#participant-name")).toHaveValue(
          "Laura Rivera",
        );
      });

      test("changes the participant name", async ({
        page,
        postParticipantNameCheckApiMock,
      }) => {
        await page.getByTestId("change-participant-name-button").click();

        const dialog = page.getByTestId("room-change-participant-name-dialog");
        await dialog.locator("#participant-name").fill("Max Doe");
        await dialog.getByTestId("dialog-save-button").click();

        await expect(postParticipantNameCheckApiMock).toHaveReceivedRequest(
          {
            json: {
              name: "Max Doe",
            },
          },
          { nth: 2 },
        );
        await expect(dialog).toBeHidden();

        await expect
          .poll(() =>
            page.evaluate(() =>
              window.localStorage.getItem("pilos_guest_name"),
            ),
          )
          .toBe(null);

        await expect(
          page.getByText("rooms.name_in_video_conference"),
        ).toBeVisible();
        await expect(page.getByText("Max Doe")).toBeVisible();
        await expect(page.getByText("Laura Rivera")).toHaveCount(0);

        // The dialog is prefilled with the current name
        await page.getByTestId("change-participant-name-button").click();
        await expect(
          dialog.getByTestId("participant-name-field"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .getByText("rooms.first_and_lastname"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .locator("#participant-name"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .locator("#participant-name"),
        ).toHaveValue("Max Doe");
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .getByText("rooms.remember_participant_name"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .locator("#remember-participant-name"),
        ).not.toBeChecked();
      });

      test("remembers the participant name", async ({
        page,
        postParticipantNameCheckApiMock,
      }) => {
        await page.getByTestId("change-participant-name-button").click();

        const dialog = page.getByTestId("room-change-participant-name-dialog");
        await expect(
          dialog.getByTestId("participant-name-field"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .getByText("rooms.first_and_lastname"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .locator("#participant-name"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .locator("#participant-name"),
        ).toHaveValue("Laura Rivera");
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .getByText("rooms.remember_participant_name"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .locator("#remember-participant-name"),
        ).not.toBeChecked();

        await dialog.locator("#remember-participant-name").check();
        await dialog.getByTestId("dialog-save-button").click();

        await postParticipantNameCheckApiMock.waitForRequest(2);
        await expect(dialog).toBeHidden();

        await expect(
          page.getByText("rooms.name_in_video_conference"),
        ).toBeVisible();
        await expect(page.getByText("Laura Rivera")).toBeVisible();
        await expect
          .poll(() =>
            page.evaluate(() =>
              window.localStorage.getItem("pilos_guest_name"),
            ),
          )
          .toBe("Laura Rivera");

        // The dialog shows the remembered state
        await page.getByTestId("change-participant-name-button").click();
        await expect(
          dialog.getByTestId("participant-name-field"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .getByText("rooms.first_and_lastname"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .locator("#participant-name"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .locator("#participant-name"),
        ).toHaveValue("Laura Rivera");
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .getByText("rooms.remember_participant_name"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .locator("#remember-participant-name"),
        ).toBeChecked();
      });

      test("forgets the remembered participant name", async ({
        page,
        postParticipantNameCheckApiMock,
      }) => {
        const dialog = page.getByTestId("room-change-participant-name-dialog");

        await test.step("remembers the current participant name", async () => {
          await page.getByTestId("change-participant-name-button").click();
          await dialog.locator("#remember-participant-name").check();
          await dialog.getByTestId("dialog-save-button").click();
          await postParticipantNameCheckApiMock.waitForRequest(2);
          await expect(dialog).toBeHidden();
          await expect
            .poll(() =>
              page.evaluate(() =>
                window.localStorage.getItem("pilos_guest_name"),
              ),
            )
            .toBe("Laura Rivera");
        });

        await test.step("reopens the dialog with the remembered name selected", async () => {
          await page.getByTestId("change-participant-name-button").click();
          await expect(
            dialog.getByTestId("participant-name-field"),
          ).toBeVisible();
          await expect(
            dialog
              .getByTestId("participant-name-field")
              .getByText("rooms.first_and_lastname"),
          ).toBeVisible();
          await expect(
            dialog
              .getByTestId("participant-name-field")
              .locator("#participant-name"),
          ).toBeVisible();
          await expect(
            dialog
              .getByTestId("participant-name-field")
              .locator("#participant-name"),
          ).toHaveValue("Laura Rivera");
          await expect(
            dialog
              .getByTestId("participant-name-field")
              .getByText("rooms.remember_participant_name"),
          ).toBeVisible();
          await expect(
            dialog
              .getByTestId("participant-name-field")
              .locator("#remember-participant-name"),
          ).toBeChecked();
        });

        await test.step("clears the stored name and keeps it in the current room", async () => {
          await dialog.locator("#remember-participant-name").uncheck();
          await dialog.getByTestId("dialog-save-button").click();

          await postParticipantNameCheckApiMock.waitForRequest(3);
          await expect(dialog).toBeHidden();

          await expect
            .poll(() =>
              page.evaluate(() =>
                window.localStorage.getItem("pilos_guest_name"),
              ),
            )
            .toBe(null);

          await expect(
            page.getByText("rooms.name_in_video_conference"),
          ).toBeVisible();
          await expect(page.getByText("Laura Rivera")).toBeVisible();
        });

        await test.step("reopens the dialog with the remember option cleared", async () => {
          await page.getByTestId("change-participant-name-button").click();
          await expect(
            dialog.getByTestId("participant-name-field"),
          ).toBeVisible();
          await expect(
            dialog
              .getByTestId("participant-name-field")
              .getByText("rooms.first_and_lastname"),
          ).toBeVisible();
          await expect(
            dialog
              .getByTestId("participant-name-field")
              .locator("#participant-name"),
          ).toBeVisible();
          await expect(
            dialog
              .getByTestId("participant-name-field")
              .locator("#participant-name"),
          ).toHaveValue("Laura Rivera");
          await expect(
            dialog
              .getByTestId("participant-name-field")
              .getByText("rooms.remember_participant_name"),
          ).toBeVisible();
          await expect(
            dialog
              .getByTestId("participant-name-field")
              .locator("#remember-participant-name"),
          ).not.toBeChecked();
        });
      });
    });
  });

  test.describe("remembered participant name is used to join (guest)", () => {
    test.beforeEach(async ({ page, roomResponse }) => {
      await setValidRememberedParticipantName(page, "Laura Rivera");
      roomResponse.data.allow_membership = true;
      roomResponse.data.current_user = null;
      await page.goto("/rooms/abc-def-123");
      await expect(
        page.getByTestId("change-participant-name-button"),
      ).toBeVisible();
    });

    test("shows the room with the remembered participant name", async ({
      page,
    }) => {
      await expect(page.getByTestId("room-access-overlay")).toBeHidden();
      await expect(page.getByText("Meeting One")).toBeVisible();
      await expect(page.getByText("John Doe")).toBeVisible();
      await expect(
        page.getByText("rooms.index.room_component.never_started"),
      ).toBeVisible();
      await expect(
        page.getByText("rooms.name_in_video_conference"),
      ).toBeVisible();
      await expect(page.getByText("Laura Rivera")).toBeVisible();
      await expect(
        page.getByTestId("room-change-participant-name-dialog"),
      ).toHaveCount(0);
      await page.getByTestId("change-participant-name-button").click();

      const dialog = page.getByTestId("room-change-participant-name-dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog.getByTestId("participant-name-field")).toBeVisible();
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .getByText("rooms.first_and_lastname"),
      ).toBeVisible();
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .locator("#participant-name"),
      ).toBeVisible();
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .locator("#participant-name"),
      ).toHaveValue("Laura Rivera");
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .getByText("rooms.remember_participant_name"),
      ).toBeVisible();
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .locator("#remember-participant-name"),
      ).toBeChecked();
    });

    test("changes the remembered participant name", async ({
      page,
      postParticipantNameCheckApiMock,
    }) => {
      const postParticipantNameCheckRequestsAfterChange =
        postParticipantNameCheckApiMock.respondWith({ status: 204 });
      const dialog = page.getByTestId("room-change-participant-name-dialog");

      await test.step("opens the dialog with the remembered name", async () => {
        await page.getByTestId("change-participant-name-button").click();
        await expect(
          dialog.getByTestId("participant-name-field"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .getByText("rooms.first_and_lastname"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .locator("#participant-name"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .locator("#participant-name"),
        ).toHaveValue("Laura Rivera");
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .getByText("rooms.remember_participant_name"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .locator("#remember-participant-name"),
        ).toBeChecked();
      });

      await test.step("validates and stores the new participant name", async () => {
        await dialog.locator("#participant-name").fill("Max Doe");
        await dialog.getByTestId("dialog-save-button").click();

        await expect(
          postParticipantNameCheckRequestsAfterChange,
        ).toHaveReceivedRequest({
          json: {
            name: "Max Doe",
          },
        });
        await expect(dialog).toBeHidden();

        await expect
          .poll(() =>
            page.evaluate(() =>
              window.localStorage.getItem("pilos_guest_name"),
            ),
          )
          .toBe("Max Doe");

        await expect(
          page.getByText("rooms.name_in_video_conference"),
        ).toBeVisible();
        await expect(page.getByText("Max Doe")).toBeVisible();
        await expect(page.getByText("Laura Rivera")).toHaveCount(0);
      });

      await test.step("prefills the reopened dialog with the new name", async () => {
        await page.getByTestId("change-participant-name-button").click();
        await expect(
          dialog.getByTestId("participant-name-field"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .getByText("rooms.first_and_lastname"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .locator("#participant-name"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .locator("#participant-name"),
        ).toHaveValue("Max Doe");
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .getByText("rooms.remember_participant_name"),
        ).toBeVisible();
        await expect(
          dialog
            .getByTestId("participant-name-field")
            .locator("#remember-participant-name"),
        ).toBeChecked();
      });
    });

    test("forgets the remembered participant name", async ({
      page,
      postParticipantNameCheckApiMock,
    }) => {
      const postParticipantNameCheckRequestsAfterChange =
        postParticipantNameCheckApiMock.respondWith({ status: 204 });
      await page.getByTestId("change-participant-name-button").click();

      const dialog = page.getByTestId("room-change-participant-name-dialog");
      await expect(dialog.getByTestId("participant-name-field")).toBeVisible();
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .getByText("rooms.first_and_lastname"),
      ).toBeVisible();
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .locator("#participant-name"),
      ).toBeVisible();
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .locator("#participant-name"),
      ).toHaveValue("Laura Rivera");
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .getByText("rooms.remember_participant_name"),
      ).toBeVisible();
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .locator("#remember-participant-name"),
      ).toBeChecked();

      await dialog.locator("#remember-participant-name").uncheck();
      await dialog.getByTestId("dialog-save-button").click();

      await postParticipantNameCheckRequestsAfterChange.waitForRequest();
      await expect(dialog).toBeHidden();

      await expect
        .poll(() =>
          page.evaluate(() => window.localStorage.getItem("pilos_guest_name")),
        )
        .toBe(null);

      await expect(
        page.getByText("rooms.name_in_video_conference"),
      ).toBeVisible();
      await expect(page.getByText("Laura Rivera")).toBeVisible();

      await page.getByTestId("change-participant-name-button").click();
      await expect(dialog.getByTestId("participant-name-field")).toBeVisible();
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .getByText("rooms.first_and_lastname"),
      ).toBeVisible();
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .locator("#participant-name"),
      ).toBeVisible();
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .locator("#participant-name"),
      ).toHaveValue("Laura Rivera");
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .getByText("rooms.remember_participant_name"),
      ).toBeVisible();
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .locator("#remember-participant-name"),
      ).not.toBeChecked();
    });

    test("422 error keeps the participant name and shows feedback after an invalid name change", async ({
      page,
      postParticipantNameCheckApiMock,
    }) => {
      const postParticipantNameCheckRequestsAfterChange =
        postParticipantNameCheckApiMock.respondWith(
          validationErrors({
            name: [
              'Name contains the following non-permitted characters: <>";',
            ],
          }),
        );
      await page.getByTestId("change-participant-name-button").click();

      const dialog = page.getByTestId("room-change-participant-name-dialog");
      await expect(dialog.getByTestId("participant-name-field")).toBeVisible();
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .getByText("rooms.first_and_lastname"),
      ).toBeVisible();
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .locator("#participant-name"),
      ).toBeVisible();
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .locator("#participant-name"),
      ).toHaveValue("Laura Rivera");
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .getByText("rooms.remember_participant_name"),
      ).toBeVisible();
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .locator("#remember-participant-name"),
      ).toBeChecked();

      await dialog
        .locator("#participant-name")
        .fill('<script>alert("HI");</script>');
      await dialog.getByTestId("dialog-save-button").click();

      await expect(
        postParticipantNameCheckRequestsAfterChange,
      ).toHaveReceivedRequest({
        json: {
          name: '<script>alert("HI");</script>',
        },
      });

      // The dialog stays open and shows the error
      await expect(dialog).toBeVisible();
      await expect(
        dialog
          .getByTestId("participant-name-field")
          .getByText(
            'Name contains the following non-permitted characters: <>";',
          ),
      ).toBeVisible();

      await dialog.getByTestId("dialog-cancel-button").click();
      await expect(dialog).toBeHidden();

      await expect(
        page.getByText("rooms.name_in_video_conference"),
      ).toBeVisible();
      await expect(page.getByText("Laura Rivera")).toBeVisible();
      await expect
        .poll(() =>
          page.evaluate(() => window.localStorage.getItem("pilos_guest_name")),
        )
        .toBe("Laura Rivera");

      // The dialog shows the current participant name again
      await page.getByTestId("change-participant-name-button").click();
      await expect(dialog.locator("#participant-name")).toHaveValue(
        "Laura Rivera",
      );
      await expect(dialog.locator("#remember-participant-name")).toBeChecked();
    });

    test("500 error keeps the name dialog open and shows a toast for the name check", async ({
      page,
      postParticipantNameCheckApiMock,
    }) => {
      const postParticipantNameCheckRequestsAfterChange =
        postParticipantNameCheckApiMock.respondWith(serverError());
      await page.getByTestId("change-participant-name-button").click();

      const dialog = page.getByTestId("room-change-participant-name-dialog");
      await expect(dialog).toBeVisible();
      await dialog.getByTestId("dialog-save-button").click();

      await expect(
        postParticipantNameCheckRequestsAfterChange,
      ).toHaveReceivedRequest({
        json: {
          name: "Laura Rivera",
        },
      });

      await expect(dialog).toBeVisible();
      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);
    });
  });

  test.describe("personalized link", () => {
    test.beforeEach(async ({ page, roomResponse, postRoomAuthApiMock }) => {
      await page.addInitScript(() => {
        window.localStorage.setItem("pilos_guest_name", "Laura Rivera");
      });
      roomResponse.data.username = "Max Doe";
      roomResponse.data.allow_membership = true;
      roomResponse.data.is_member = true;
      roomResponse.data.current_user = null;
      postRoomAuthApiMock.respondWith({
        status: 201,
        json: { data: { id: "roomAuthToken", type: 1 } },
      });
    });

    test("422 error clears an invalid remembered name and ignores the URL access code", async ({
      page,
      getRoomApiMock,
      postParticipantNameCheckApiMock,
      postRoomAuthApiMock,
    }) => {
      const postParticipantNameCheckRequestsAfterChange =
        postParticipantNameCheckApiMock.respondWith(
          validationErrors({
            name: [
              'Name contains the following non-permitted characters: <>";',
            ],
          }),
        );

      await page.goto(
        "/rooms/abc-def-123#personalizedLink=xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
      );

      await expect(
        postParticipantNameCheckRequestsAfterChange,
      ).toHaveReceivedRequest({
        json: {
          name: "Laura Rivera",
        },
      });
      await expect(postRoomAuthApiMock).toHaveReceivedRequest({
        json: {
          personalized_link_token:
            "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
          type: 1,
        },
      });

      // The room is requested with the room auth token
      await expect
        .poll(() =>
          getRoomApiMock.requests.some(
            (request) =>
              getRequestQuery(request).room_auth_token === "roomAuthToken",
          ),
        )
        .toBe(true);
      const request = getRoomApiMock.requests.find(
        (request) =>
          getRequestQuery(request).room_auth_token === "roomAuthToken",
      );
      expect(getRequestQuery(request)).toMatchObject({
        room_auth_token: "roomAuthToken",
        room_auth_token_type: "1",
      });

      await expect
        .poll(() =>
          page.evaluate(() =>
            window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
          ),
        )
        .toBe(
          "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
        );

      // The personalized link is removed from the url
      await expect(page).toHaveURL(
        (url) => !url.hash.includes("personalizedLink"),
      );

      // The participant name of the personalized link is shown and can not be changed
      await expect(page.getByText("Meeting One")).toBeVisible();
      await expect(page.getByText("John Doe")).toBeVisible();
      await expect(
        page.getByText("rooms.index.room_component.never_started"),
      ).toBeVisible();
      await expect(
        page.getByText("rooms.name_in_video_conference"),
      ).toBeVisible();
      await expect(page.getByText("Max Doe")).toBeVisible();
      await expect(
        page.getByTestId("change-participant-name-button"),
      ).toHaveCount(0);

      await expect
        .poll(() =>
          page.evaluate(() => window.localStorage.getItem("pilos_guest_name")),
        )
        .toBe(null);
    });

    test("500 error preserves the remembered name and shows a toast during the name check", async ({
      page,
      getRoomApiMock,
      postParticipantNameCheckApiMock,
      postRoomAuthApiMock,
    }) => {
      const postParticipantNameCheckRequestsAfterChange =
        postParticipantNameCheckApiMock.respondWith(serverError());

      await page.goto(
        "/rooms/abc-def-123#personalizedLink=xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
      );

      await expect(
        postParticipantNameCheckRequestsAfterChange,
      ).toHaveReceivedRequest({
        json: {
          name: "Laura Rivera",
        },
      });
      await expect(postRoomAuthApiMock).toHaveReceivedRequest({
        json: {
          personalized_link_token:
            "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
          type: 1,
        },
      });

      // The room is requested with the room auth token
      await expect
        .poll(() =>
          getRoomApiMock.requests.some(
            (request) =>
              getRequestQuery(request).room_auth_token === "roomAuthToken",
          ),
        )
        .toBe(true);
      const request = getRoomApiMock.requests.find(
        (request) =>
          getRequestQuery(request).room_auth_token === "roomAuthToken",
      );
      expect(getRequestQuery(request)).toMatchObject({
        room_auth_token: "roomAuthToken",
        room_auth_token_type: "1",
      });

      await expect
        .poll(() =>
          page.evaluate(() =>
            window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
          ),
        )
        .toBe(
          "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
        );

      // The personalized link is removed from the url
      await expect(page).toHaveURL(
        (url) => !url.hash.includes("personalizedLink"),
      );

      // The participant name of the personalized link is shown and can not be changed
      await expect(page.getByText("Meeting One")).toBeVisible();
      await expect(page.getByText("John Doe")).toBeVisible();
      await expect(
        page.getByText("rooms.index.room_component.never_started"),
      ).toBeVisible();
      await expect(
        page.getByText("rooms.name_in_video_conference"),
      ).toBeVisible();
      await expect(page.getByText("Max Doe")).toBeVisible();
      await expect(
        page.getByTestId("change-participant-name-button"),
      ).toHaveCount(0);

      await expect
        .poll(() =>
          page.evaluate(() => window.localStorage.getItem("pilos_guest_name")),
        )
        .toBe("Laura Rivera");

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);
    });
  });
});
