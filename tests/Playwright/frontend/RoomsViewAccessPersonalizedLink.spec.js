import {
  unauthorized,
  errorResponse,
  validationErrors,
  modelNotFound,
  serverError,
} from "../support/api.js";
import { mergeTests } from "@playwright/test";
import { test as roomFileControllerTest } from "../support/fixtures/roomFileController.js";
import { test as roomTypeControllerTest } from "../support/fixtures/roomTypeController.js";
import { test as roomControllerTest } from "../support/fixtures/roomController.js";
import { test as participantNameCheckTest } from "../support/fixtures/participantNameCheck.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";

import { expectAuthToken, expectNoAuthToken } from "../support/room.js";

const test = mergeTests(
  roomControllerTest,
  participantNameCheckTest,
  roomFileControllerTest,
  roomTypeControllerTest,
);

test.use({ roomFilesFixtureName: "roomFilesNoDetails.json" });

test.describe("Rooms view access with personalized link", () => {
  test.beforeEach(async ({ postRoomAuthApiMock }) => {
    postRoomAuthApiMock.respondWith({
      status: 201,
      json: { data: { id: "roomAuthToken", type: 1 } },
    });
  });

  test.describe("guest with personalized link", () => {
    test.beforeEach(async ({ roomResponse }) => {
      roomResponse.data.username = "Laura Rivera";
      roomResponse.data.allow_membership = true;
      roomResponse.data.is_member = true;
      roomResponse.data.current_user = null;
    });

    test("shows loading spinner until the room auth request is answered", async ({
      page,
      postRoomAuthApiMock,
    }) => {
      postRoomAuthApiMock.respondWith({
        status: 201,
        json: { data: { id: "roomAuthToken", type: 1 } },
        hold: true,
      });

      await page.goto(
        "/rooms/abc-def-123#personalizedLink=xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
      );

      await expect(page.getByTestId("room-loading-spinner")).toBeVisible();
      await postRoomAuthApiMock.release();

      await expect(page).toHaveTitle("Meeting One - PILOS Test");
      await expect(page.getByTestId("room-loading-spinner")).toBeHidden();
    });

    test("authenticates from the hash, stores the link and shows the participant room", async ({
      page,
      getRoomApiMock,
      postRoomAuthApiMock,
    }) => {
      await page.goto(
        "/rooms/abc-def-123#personalizedLink=xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
      );

      await test.step("authenticates with the link from the hash and loads the room with the token", async () => {
        await expect(page).toHaveTitle("Meeting One - PILOS Test");
        await expect(postRoomAuthApiMock).toHaveReceivedRequest({
          json: {
            personalized_link_token:
              "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
            type: 1,
          },
        });

        expectAuthToken(await getRoomApiMock.waitForRequest(), "1");
      });

      await test.step("stores the link in the sessionStorage and removes it from the url", async () => {
        await expect
          .poll(() =>
            page.evaluate(() =>
              window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
            ),
          )
          .toBe(
            "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
          );

        await expect(page).toHaveURL(
          (url) => !url.href.includes("#personalizedLink"),
        );
      });

      await test.step("shows the room as participant", async () => {
        await expect(page.getByText("Meeting One").first()).toBeVisible();
        await expect(page.getByText("John Doe").first()).toBeVisible();
        await expect(
          page.getByText("rooms.index.room_component.never_started"),
        ).toBeVisible();
        await expect(
          page.getByText("rooms.name_in_video_conference"),
        ).toBeVisible();
        await expect(page.getByText("Laura Rivera")).toBeVisible();
        await expect(
          page.getByTestId("change-participant-name-button"),
        ).toHaveCount(0);
        await expect(page.getByTestId("reload-room-button")).toBeVisible();
        await expect(
          page.getByTestId("room-join-membership-button"),
        ).toHaveCount(0);
        await expect(
          page.getByTestId("room-end-membership-button"),
        ).toHaveCount(0);
        await expect(page.getByTestId("room-favorites-button")).toHaveCount(0);
        await expect(page.locator("#tab-files")).toBeVisible();
        await expect(page.locator("#tab-recordings")).toBeVisible();
        for (const tab of [
          "description",
          "members",
          "tokens",
          "history",
          "settings",
        ]) {
          await expect(page.locator(`#tab-${tab}`)).toHaveCount(0);
        }
        await expect(page.getByText("rooms.files.title")).toBeVisible();
        await expect(page.getByTestId("room-share-button")).toHaveCount(0);
      });
    });

    test("shows the room as moderator", async ({
      page,
      roomResponse,
      getRoomApiMock,
      postRoomAuthApiMock,
    }) => {
      roomResponse.data.is_moderator = true;

      await page.goto(
        "/rooms/abc-def-123#personalizedLink=xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
      );

      await expect(page).toHaveTitle("Meeting One - PILOS Test");
      await expect(postRoomAuthApiMock).toHaveReceivedRequest({
        json: {
          personalized_link_token:
            "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
          type: 1,
        },
      });

      expectAuthToken(await getRoomApiMock.waitForRequest(), "1");
      await expect
        .poll(() =>
          page.evaluate(() =>
            window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
          ),
        )
        .toBe(
          "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
        );

      await expect(page).toHaveURL(
        (url) => !url.href.includes("#personalizedLink"),
      );

      await expect(page.getByText("Meeting One").first()).toBeVisible();
      await expect(page.getByText("John Doe").first()).toBeVisible();
      await expect(
        page.getByText("rooms.index.room_component.never_started"),
      ).toBeVisible();
      await expect(
        page.getByText("rooms.name_in_video_conference"),
      ).toBeVisible();
      await expect(page.getByText("Laura Rivera")).toBeVisible();
      await expect(
        page.getByTestId("change-participant-name-button"),
      ).toHaveCount(0);
      await expect(page.getByTestId("reload-room-button")).toBeVisible();
      await expect(page.getByTestId("room-join-membership-button")).toHaveCount(
        0,
      );
      await expect(page.getByTestId("room-end-membership-button")).toHaveCount(
        0,
      );
      await expect(page.getByTestId("room-favorites-button")).toHaveCount(0);
      await expect(page.locator("#tab-files")).toBeVisible();
      await expect(page.locator("#tab-recordings")).toBeVisible();
      for (const tab of [
        "description",
        "members",
        "tokens",
        "history",
        "settings",
      ]) {
        await expect(page.locator(`#tab-${tab}`)).toHaveCount(0);
      }
      await expect(page.getByText("rooms.files.title")).toBeVisible();
      await expect(page.getByTestId("room-share-button")).toHaveCount(0);
    });

    test("authenticates with the link from the legacy route", async ({
      page,
      getRoomApiMock,
      postRoomAuthApiMock,
    }) => {
      await page.goto(
        "/rooms/abc-def-123/xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
      );

      await expect(page).toHaveTitle("Meeting One - PILOS Test");
      await expect(postRoomAuthApiMock).toHaveReceivedRequest({
        json: {
          personalized_link_token:
            "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
          type: 1,
        },
      });

      expectAuthToken(await getRoomApiMock.waitForRequest(), "1");
      await expect
        .poll(() =>
          page.evaluate(() =>
            window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
          ),
        )
        .toBe(
          "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
        );

      // The link is neither visible as hash nor as path
      await expect(page).toHaveURL(
        (url) => !url.href.includes("#personalizedLink"),
      );

      await expect(page).toHaveURL(
        (url) =>
          !url.href.includes(
            "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
          ),
      );

      await expect(page.getByText("Meeting One").first()).toBeVisible();
      await expect(page.getByText("John Doe").first()).toBeVisible();
      await expect(
        page.getByText("rooms.index.room_component.never_started"),
      ).toBeVisible();
      await expect(
        page.getByText("rooms.name_in_video_conference"),
      ).toBeVisible();
      await expect(page.getByText("Laura Rivera")).toBeVisible();
      await expect(
        page.getByTestId("change-participant-name-button"),
      ).toHaveCount(0);
      await expect(page.getByTestId("reload-room-button")).toBeVisible();
      await expect(page.getByTestId("room-join-membership-button")).toHaveCount(
        0,
      );
      await expect(page.getByTestId("room-end-membership-button")).toHaveCount(
        0,
      );
      await expect(page.getByTestId("room-favorites-button")).toHaveCount(0);
      await expect(page.locator("#tab-files")).toBeVisible();
      await expect(page.locator("#tab-recordings")).toBeVisible();
      for (const tab of [
        "description",
        "members",
        "tokens",
        "history",
        "settings",
      ]) {
        await expect(page.locator(`#tab-${tab}`)).toHaveCount(0);
      }
      await expect(page.getByText("rooms.files.title")).toBeVisible();
      await expect(page.getByTestId("room-share-button")).toHaveCount(0);
    });

    test("reuses the link from the sessionStorage after a reload", async ({
      page,
      getRoomApiMock,
      postRoomAuthApiMock,
    }) => {
      await page.goto(
        "/rooms/abc-def-123#personalizedLink=xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
      );
      await expect(page.getByText("Meeting One").first()).toBeVisible();
      await expect(page.getByText("John Doe").first()).toBeVisible();
      await expect(
        page.getByText("rooms.index.room_component.never_started"),
      ).toBeVisible();

      await page.reload();

      await expect(postRoomAuthApiMock).toHaveReceivedRequest(
        {
          json: {
            personalized_link_token:
              "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
            type: 1,
          },
        },
        { nth: 2 },
      );

      expectAuthToken(await getRoomApiMock.waitForRequest(2), "1");
      await expect
        .poll(() =>
          page.evaluate(() =>
            window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
          ),
        )
        .toBe(
          "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
        );

      await expect(page.getByText("Meeting One").first()).toBeVisible();
      await expect(page.getByText("John Doe").first()).toBeVisible();
      await expect(
        page.getByText("rooms.index.room_component.never_started"),
      ).toBeVisible();
      await expect(
        page.getByText("rooms.name_in_video_conference"),
      ).toBeVisible();
      await expect(page.getByText("Laura Rivera")).toBeVisible();
      await expect(
        page.getByTestId("change-participant-name-button"),
      ).toHaveCount(0);
      await expect(page.getByTestId("reload-room-button")).toBeVisible();
      await expect(page.getByTestId("room-join-membership-button")).toHaveCount(
        0,
      );
      await expect(page.getByTestId("room-end-membership-button")).toHaveCount(
        0,
      );
      await expect(page.getByTestId("room-favorites-button")).toHaveCount(0);
      await expect(page.locator("#tab-files")).toBeVisible();
      await expect(page.locator("#tab-recordings")).toBeVisible();
      for (const tab of [
        "description",
        "members",
        "tokens",
        "history",
        "settings",
      ]) {
        await expect(page.locator(`#tab-${tab}`)).toHaveCount(0);
      }
      await expect(page.getByText("rooms.files.title")).toBeVisible();
      await expect(page.getByTestId("room-share-button")).toHaveCount(0);
    });

    test("401 error clears an invalid personalized link on reload and shows its feedback", async ({
      page,
      postRoomAuthApiMock,
      getRoomApiMock,
    }) => {
      await page.goto(
        "/rooms/abc-def-123#personalizedLink=xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
      );
      await expect(page.getByText("Meeting One").first()).toBeVisible();
      await expect(page.getByText("John Doe").first()).toBeVisible();
      await expect(
        page.getByText("rooms.index.room_component.never_started"),
      ).toBeVisible();

      const postRoomAuthRequestsAfterChange = postRoomAuthApiMock.respondWith(
        unauthorized("invalid_personalized_link"),
      );
      const getRoomRequestsAfterChange = getRoomApiMock.respondWith(
        unauthorized("invalid_auth_token"),
      );

      await page.getByTestId("reload-room-button").click();

      expectAuthToken(await getRoomRequestsAfterChange.waitForRequest(), "1");
      await postRoomAuthRequestsAfterChange.waitForRequest();
      await expect
        .poll(() =>
          page.evaluate(() =>
            window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
          ),
        )
        .toBe(null);

      await expectToastAndClose(page, "rooms.flash.personalized_link_invalid");
      await expect(
        page.getByText("rooms.invalid_personalized_link").first(),
      ).toBeVisible();
      await expect(page).toHaveURL((url) =>
        url.href.includes("/rooms/abc-def-123/invalid_personalized_link"),
      );
    });

    test("401 error clears an invalid access token on reload and shows its feedback", async ({
      page,
      getRoomApiMock,
      postRoomAuthApiMock,
    }) => {
      await page.goto(
        "/rooms/abc-def-123#personalizedLink=xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
      );
      await expect(page.getByText("Meeting One").first()).toBeVisible();
      await expect(page.getByText("John Doe").first()).toBeVisible();
      await expect(
        page.getByText("rooms.index.room_component.never_started"),
      ).toBeVisible();

      await expect
        .poll(() =>
          page.evaluate(() =>
            window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
          ),
        )
        .toBe(
          "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
        );

      const getRoomRequestsAfterChange = getRoomApiMock.respondWith(
        unauthorized("invalid_auth_token"),
      );
      const postRoomAuthRequestsAfterChange = postRoomAuthApiMock.respondWith(
        unauthorized("invalid_personalized_link"),
      );
      await page.getByTestId("reload-room-button").click();

      expectAuthToken(await getRoomRequestsAfterChange.waitForRequest(), "1");
      await postRoomAuthRequestsAfterChange.waitForRequest();
      await expect
        .poll(() =>
          page.evaluate(() =>
            window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
          ),
        )
        .toBe(null);

      await expectToastAndClose(page, "rooms.flash.personalized_link_invalid");
      await expect(
        page.getByText("rooms.invalid_personalized_link").first(),
      ).toBeVisible();
      await expect(page).toHaveURL((url) =>
        url.href.includes("/rooms/abc-def-123/invalid_personalized_link"),
      );
    });

    test("420 error redirects guests to the home page", async ({
      page,
      getRoomApiMock,
    }) => {
      await page.goto(
        "/rooms/abc-def-123#personalizedLink=xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
      );
      await expect(page.getByText("Meeting One").first()).toBeVisible();
      await expect(page.getByText("John Doe").first()).toBeVisible();
      await expect(
        page.getByText("rooms.index.room_component.never_started"),
      ).toBeVisible();

      await expect
        .poll(() =>
          page.evaluate(() =>
            window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
          ),
        )
        .toBe(
          "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
        );

      const getRoomRequestsAfterChange = getRoomApiMock.respondWith(
        errorResponse(420, "guests_only"),
      );

      await page.getByTestId("reload-room-button").click();

      await getRoomRequestsAfterChange.waitForRequest();
      await expectToastAndClose(page, "app.flash.guests_only");
      await expect(page).toHaveURL((url) => url.pathname === "/");
    });
  });

  test.describe("room auth request errors", () => {
    test("401 error clears an invalid personalized link and shows feedback", async ({
      page,
      postRoomAuthApiMock,
    }) => {
      const postRoomAuthRequestsAfterChange = postRoomAuthApiMock.respondWith(
        unauthorized("invalid_personalized_link"),
      );

      await page.goto(
        "/rooms/abc-def-123#personalizedLink=E401evVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
      );

      await expect(postRoomAuthRequestsAfterChange).toHaveReceivedRequest({
        json: {
          personalized_link_token:
            "E401evVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
          type: 1,
        },
      });

      await expect
        .poll(() =>
          page.evaluate(() =>
            window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
          ),
        )
        .toBe(null);

      await expectToastAndClose(page, "rooms.flash.personalized_link_invalid");
      await expect(
        page.getByText("rooms.invalid_personalized_link").first(),
      ).toBeVisible();
      await expect(page).toHaveURL((url) =>
        url.href.includes("/rooms/abc-def-123/invalid_personalized_link"),
      );
    });

    test("422 error clears an invalid personalized link and shows feedback", async ({
      page,
      postRoomAuthApiMock,
    }) => {
      const postRoomAuthRequestsAfterChange = postRoomAuthApiMock.respondWith(
        validationErrors(
          {
            personalized_link_token: ["The Access token field is required."],
          },
          "The Access token field is required.",
        ),
      );

      await page.goto(
        "/rooms/abc-def-123#personalizedLink=E422evVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
      );

      await expect(postRoomAuthRequestsAfterChange).toHaveReceivedRequest({
        json: {
          personalized_link_token:
            "E422evVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
          type: 1,
        },
      });

      await expect
        .poll(() =>
          page.evaluate(() =>
            window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
          ),
        )
        .toBe(null);

      await expectToastAndClose(page, "rooms.flash.personalized_link_invalid");
      await expect(
        page.getByText("rooms.invalid_personalized_link").first(),
      ).toBeVisible();
      await expect(page).toHaveURL((url) =>
        url.href.includes("/rooms/abc-def-123/invalid_personalized_link"),
      );
    });

    test("420 error shows the guests-only message and leaves the room", async ({
      page,
      postRoomAuthApiMock,
    }) => {
      const postRoomAuthRequestsAfterChange = postRoomAuthApiMock.respondWith(
        errorResponse(420, "guests_only"),
      );

      await page.goto(
        "/rooms/abc-def-123#personalizedLink=E420evVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
      );

      await expect(postRoomAuthRequestsAfterChange).toHaveReceivedRequest({
        json: {
          personalized_link_token:
            "E420evVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
          type: 1,
        },
      });

      await expect
        .poll(() =>
          page.evaluate(() =>
            window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
          ),
        )
        .toBe(
          "E420evVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
        );

      await expectToastAndClose(page, "app.flash.guests_only");
      await expect(page).toHaveURL((url) => url.pathname === "/");

      await expect(page).toHaveURL(
        (url) => !url.href.includes("rooms/abc-def-123"),
      );
    });

    test("404 page appears after a personalized-link request", async ({
      page,
      postRoomAuthApiMock,
    }) => {
      const postRoomAuthRequestsAfterChange = postRoomAuthApiMock.respondWith(
        modelNotFound("room", ["abc-def-123"]),
      );

      await page.goto(
        "/rooms/abc-def-123#personalizedLink=E404evVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
      );

      await expect(postRoomAuthRequestsAfterChange).toHaveReceivedRequest({
        json: {
          personalized_link_token:
            "E404evVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
          type: 1,
        },
      });

      await expect(page).toHaveURL((url) => url.pathname === "/404");

      await expect(page).toHaveURL(
        (url) => !url.href.includes("rooms/abc-def-123"),
      );

      await expectToastAndClose(page, [
        'app.flash.model_not_found.title_{"model":"app.model.room"}',
        'app.flash.model_not_found.details_{"ids":"abc-def-123"}',
      ]);
    });

    test.describe("server error (500)", () => {
      test.beforeEach(async ({ page, roomResponse, postRoomAuthApiMock }) => {
        roomResponse.data.username = "Laura Rivera";
        roomResponse.data.allow_membership = true;
        roomResponse.data.is_member = true;
        roomResponse.data.current_user = null;
        postRoomAuthApiMock.respondWith(serverError());

        await page.goto(
          "/rooms/abc-def-123#personalizedLink=E500evVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
        );
      });

      test("shows an error and a reload button", async ({
        page,
        postRoomAuthApiMock,
      }) => {
        await expect(postRoomAuthApiMock).toHaveReceivedRequest({
          json: {
            personalized_link_token:
              "E500evVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
            type: 1,
          },
        });

        await expect
          .poll(() =>
            page.evaluate(() =>
              window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
            ),
          )
          .toBe(
            "E500evVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
          );

        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);
        await expect(page.getByTestId("reload-button")).toBeVisible();
        await expect(page).toHaveURL(
          (url) => !url.href.includes("#personalizedLink"),
        );
      });

      test("keeps the error after a reload and reuses the link from the sessionStorage", async ({
        page,
        postRoomAuthApiMock,
      }) => {
        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);
        await expect(page.getByTestId("reload-button")).toBeVisible();

        await page.reload();

        await expect(postRoomAuthApiMock).toHaveReceivedRequest(
          {
            json: {
              personalized_link_token:
                "E500evVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
              type: 1,
            },
          },
          { nth: 2 },
        );

        await expect
          .poll(() =>
            page.evaluate(() =>
              window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
            ),
          )
          .toBe(
            "E500evVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
          );

        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);
        await expect(page.getByTestId("reload-button")).toBeVisible();
      });

      test("reloads the room using the personalized link", async ({
        page,
        getRoomApiMock,
        postRoomAuthApiMock,
      }) => {
        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);
        await expect(page.getByTestId("reload-button")).toBeVisible();

        const postRoomAuthRequestsAfterChange = postRoomAuthApiMock.respondWith(
          {
            status: 201,
            json: { data: { id: "roomAuthToken", type: 1 } },
          },
        );

        await page.getByTestId("reload-button").click();

        await expect(postRoomAuthRequestsAfterChange).toHaveReceivedRequest({
          json: {
            personalized_link_token:
              "E500evVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
            type: 1,
          },
        });

        expectAuthToken(await getRoomApiMock.waitForRequest(), "1");
        await expect
          .poll(() =>
            page.evaluate(() =>
              window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
            ),
          )
          .toBe(
            "E500evVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
          );

        await expect(page.getByText("Meeting One").first()).toBeVisible();
        await expect(page.getByText("John Doe").first()).toBeVisible();
        await expect(
          page.getByText("rooms.index.room_component.never_started"),
        ).toBeVisible();
      });
    });
  });

  test.describe("room request errors", () => {
    test.beforeEach(async ({ roomResponse }) => {
      roomResponse.data.username = "Laura Rivera";
      roomResponse.data.allow_membership = true;
      roomResponse.data.is_member = true;
      roomResponse.data.current_user = null;
    });

    test("401 error refreshes auth and rejects the invalid personalized link", async ({
      page,
      getRoomApiMock,
      postRoomAuthApiMock,
    }) => {
      const getRoomRequestsAfterChange = getRoomApiMock.respondWith(
        unauthorized("invalid_auth_token", { hold: true }),
      );

      await page.goto(
        "/rooms/abc-def-123#personalizedLink=xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
      );

      await expect(postRoomAuthApiMock).toHaveReceivedRequest({
        json: {
          personalized_link_token:
            "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
          type: 1,
        },
      });

      // The second auth request (after the invalid token) is held, then answered with an invalid link
      const postRoomAuthRequestsAfterChange = postRoomAuthApiMock.respondWith(
        unauthorized("invalid_personalized_link", { hold: true }),
      );
      await getRoomApiMock.release();

      expectAuthToken(await getRoomRequestsAfterChange.waitForRequest(), "1");
      await expect(postRoomAuthRequestsAfterChange).toHaveReceivedRequest({
        json: {
          personalized_link_token:
            "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
          type: 1,
        },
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

      await postRoomAuthApiMock.release();

      await expect
        .poll(() =>
          page.evaluate(() =>
            window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
          ),
        )
        .toBe(null);

      await expectToastAndClose(page, "rooms.flash.personalized_link_invalid");
      await expect(
        page.getByText("rooms.invalid_personalized_link").first(),
      ).toBeVisible();
      await expect(page).toHaveURL((url) =>
        url.href.includes("/rooms/abc-def-123/invalid_personalized_link"),
      );
    });

    test("420 error redirects guests away from the room", async ({
      page,
      getRoomApiMock,
      postRoomAuthApiMock,
    }) => {
      const getRoomRequestsAfterChange = getRoomApiMock.respondWith(
        errorResponse(420, "guests_only"),
      );

      await page.goto(
        "/rooms/abc-def-123#personalizedLink=xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
      );

      await expect(postRoomAuthApiMock).toHaveReceivedRequest({
        json: {
          personalized_link_token:
            "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
          type: 1,
        },
      });

      expectAuthToken(await getRoomRequestsAfterChange.waitForRequest(), "1");
      await expect
        .poll(() =>
          page.evaluate(() =>
            window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
          ),
        )
        .toBe(
          "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
        );

      await expectToastAndClose(page, "app.flash.guests_only");
      await expect(page).toHaveURL((url) => url.pathname === "/");

      await expect(page).toHaveURL(
        (url) => !url.href.includes("rooms/abc-def-123"),
      );
    });

    test.describe("server error (500)", () => {
      test.beforeEach(async ({ page, getRoomApiMock }) => {
        getRoomApiMock.respondWith(serverError());

        await page.goto(
          "/rooms/abc-def-123#personalizedLink=xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
        );
      });

      test("shows an error and a reload button", async ({
        page,
        postRoomAuthApiMock,
        getRoomApiMock,
      }) => {
        await expect(postRoomAuthApiMock).toHaveReceivedRequest({
          json: {
            personalized_link_token:
              "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
            type: 1,
          },
        });

        expectAuthToken(await getRoomApiMock.waitForRequest(), "1");
        await expect
          .poll(() =>
            page.evaluate(() =>
              window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
            ),
          )
          .toBe(
            "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
          );

        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);
        await expect(page.getByTestId("reload-button")).toBeVisible();
      });

      test("reuses the room authentication token on reload", async ({
        page,
        roomResponse,
        postRoomAuthApiMock,
        getRoomApiMock,
      }) => {
        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);
        await expect(page.getByTestId("reload-button")).toBeVisible();

        const postRoomAuthRequestsAfterChange = postRoomAuthApiMock.respondWith(
          {
            status: 201,
            json: { data: { id: "differentToken", type: 1 } },
          },
        );
        const getRoomRequestsAfterChange = getRoomApiMock.respondWith({
          json: roomResponse,
        });

        await page.getByTestId("reload-button").click();

        expectAuthToken(await getRoomRequestsAfterChange.waitForRequest(), "1");
        await expect
          .poll(() =>
            page.evaluate(() =>
              window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
            ),
          )
          .toBe(
            "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
          );

        await expect(page.getByText("Meeting One").first()).toBeVisible();
        await expect(page.getByText("John Doe").first()).toBeVisible();
        await expect(
          page.getByText("rooms.index.room_component.never_started"),
        ).toBeVisible();

        // The auth request was not sent again
        expect(postRoomAuthRequestsAfterChange.requests).toHaveLength(0);
      });
    });
  });

  test.describe("authenticated user", () => {
    test.use({ authenticated: true });

    test.beforeEach(async ({ roomResponse }) => {
      roomResponse.data.owner = { id: 2, name: "Max Doe" };
      roomResponse.data.is_member = true;
      roomResponse.data.is_moderator = true;
      roomResponse.data.allow_membership = true;
    });

    test("visiting with a personalized link in the hash redirects away from the room", async ({
      page,
      getRoomApiMock,
    }) => {
      await page.goto(
        "/rooms/abc-def-123#personalizedLink=xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
      );

      await expectToastAndClose(page, "app.flash.guests_only");
      await expect(page).toHaveURL((url) => url.pathname === "/");

      expect(getRoomApiMock.requests).toHaveLength(0);
    });

    test("a personalized link in the sessionStorage is ignored and cleared", async ({
      page,
      getRoomApiMock,
      postRoomAuthApiMock,
    }) => {
      await page.addInitScript(() =>
        window.sessionStorage.setItem(
          "roomPersonalizedLink_abc-def-123",
          "xWDCevVTcMys1ftzt3nFPgU56Wf32fopFWgAEBtklSkFU22z1ntA4fBHsHeMygMiOa9szJbNEfBAgEWSLNWg2gcF65PwPZ2ylPQR",
        ),
      );

      await page.goto("/rooms/abc-def-123");

      // Room is requested without auth token
      expectNoAuthToken(await getRoomApiMock.waitForRequest());

      await expect(page.getByText("Meeting One").first()).toBeVisible();

      // No participant name is shown
      await expect(
        page.getByText("rooms.name_in_video_conference"),
      ).toHaveCount(0);
      await expect(
        page.getByTestId("change-participant-name-button"),
      ).toHaveCount(0);

      await expect
        .poll(() =>
          page.evaluate(() =>
            window.sessionStorage.getItem("roomPersonalizedLink_abc-def-123"),
          ),
        )
        .toBe(null);

      expect(postRoomAuthApiMock.requests).toHaveLength(0);
    });
  });
});
