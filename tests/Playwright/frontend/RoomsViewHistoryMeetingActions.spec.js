import { mergeTests } from "@playwright/test";
import { test as roomControllerTest } from "../support/fixtures/roomController.js";
import { test as roomFileControllerTest } from "../support/fixtures/roomFileController.js";
import { test as participantNameCheckTest } from "../support/fixtures/participantNameCheck.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";
import { mockApiRequest, serverError, modelNotFound } from "../support/api.js";
import { checkRoomAuthErrors } from "../support/room.js";

const test = mergeTests(
  roomControllerTest,
  roomFileControllerTest,
  participantNameCheckTest,
);

test.use({ authenticated: true });

test.describe("Rooms view history meeting actions", () => {
  test.describe("stats", () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/rooms/abc-def-123#tab=history");
      await expect(page.getByTestId("room-history-item")).not.toHaveCount(0);
      await expect(
        page.getByTestId("room-history-statistic-dialog"),
      ).toHaveCount(0);
    });

    test("loads and displays meeting statistics", async ({ page }) => {
      const getMeetingStatsApiMock = await mockApiRequest(
        page,
        "GET",
        "meetings/3a3e504a-d2c4-431c-8ca1-a62598e66761/stats",
        {
          path: "tests/Playwright/test-data/roomHistoryStats.json",
          hold: true,
        },
      );

      await page
        .getByTestId("room-history-item")
        .nth(4)
        .getByTestId("room-history-statistic-button")
        .click();

      const dialog = page.getByTestId("room-history-statistic-dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(
        'meetings.stats.modal_title_{"room":"Meeting One"}',
      );
      await expect(dialog).toContainText("06/18/2021, 09:12");
      await expect(dialog).toContainText("meetings.stats.no_breakout_support");

      await test.step("shows the loading overlay for meeting stats", async () => {
        await expect(dialog.getByTestId("overlay")).toBeVisible();
      });

      await getMeetingStatsApiMock.waitForRequest();
      await getMeetingStatsApiMock.release();

      // Check that overlay is hidden
      await expect(dialog.getByTestId("overlay")).toHaveCount(0);

      // Check that chart is displayed
      const canvas = dialog.getByTestId("chart").locator("> canvas");
      await expect(canvas).toBeVisible();
      await expect(canvas).toHaveAttribute("style", /display: block/);
      const pixelRatio = await page.evaluate(() => window.devicePixelRatio);
      await expect(canvas).toHaveAttribute("width", String(1163 * pixelRatio));
    });

    test("500 error shows a toast in the statistics dialog", async ({
      page,
    }) => {
      const getMeetingStatsApiMock = await mockApiRequest(
        page,
        "GET",
        "meetings/3a3e504a-d2c4-431c-8ca1-a62598e66761/stats",
        serverError(),
      );

      await page
        .getByTestId("room-history-item")
        .nth(4)
        .getByTestId("room-history-statistic-button")
        .click();
      await getMeetingStatsApiMock.waitForRequest();

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);

      // Close dialog
      await page.getByTestId("dialog-header-close-button").click();
      await expect(
        page.getByTestId("room-history-statistic-dialog"),
      ).toHaveCount(0);
    });

    test("468 error closes the statistics dialog and reloads history", async ({
      page,
      getRoomMeetingsApiMock,
    }) => {
      const getMeetingStatsApiMock = await mockApiRequest(
        page,
        "GET",
        "meetings/3a3e504a-d2c4-431c-8ca1-a62598e66761/stats",
        {
          status: 468,
          json: { message: "The usage data is unavailable." },
        },
      );
      const historyCount = getRoomMeetingsApiMock.requests.length;

      await page
        .getByTestId("room-history-item")
        .nth(4)
        .getByTestId("room-history-statistic-button")
        .click();
      await getMeetingStatsApiMock.waitForRequest();

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"The usage data is unavailable."}',
        'app.flash.server_error.error_code_{"statusCode":468}',
      ]);

      // Check if dialog is closed and meeting list is reloaded
      await expect(
        page.getByTestId("room-history-statistic-dialog"),
      ).toHaveCount(0);
      await getRoomMeetingsApiMock.waitForRequest(historyCount + 1);
    });

    test("404 error closes the statistics dialog and reloads history", async ({
      page,
      getRoomMeetingsApiMock,
    }) => {
      const getMeetingStatsApiMock = await mockApiRequest(
        page,
        "GET",
        "meetings/3a3e504a-d2c4-431c-8ca1-a62598e66761/stats",
        modelNotFound("meeting", ["3a3e504a-d2c4-431c-8ca1-a62598e66761"]),
      );
      const historyCount = getRoomMeetingsApiMock.requests.length;

      await page
        .getByTestId("room-history-item")
        .nth(4)
        .getByTestId("room-history-statistic-button")
        .click();
      await getMeetingStatsApiMock.waitForRequest();

      await expectToastAndClose(page, [
        'app.flash.model_not_found.title_{"model":"app.model.meeting"}',
        'app.flash.model_not_found.details_{"ids":"3a3e504a-d2c4-431c-8ca1-a62598e66761"}',
      ]);

      // Check if dialog is closed and meeting list is reloaded
      await expect(
        page.getByTestId("room-history-statistic-dialog"),
      ).toHaveCount(0);
      await getRoomMeetingsApiMock.waitForRequest(historyCount + 1);
    });

    test("401 error requests authentication for meeting statistics", async ({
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
          "GET",
          "meetings/3a3e504a-d2c4-431c-8ca1-a62598e66761/stats",
          { status: 401 },
        ),
        roomTabName: "history",
        triggerRequestActions: (page) =>
          page
            .getByTestId("room-history-item")
            .nth(4)
            .getByTestId("room-history-statistic-button")
            .click(),
      });
    });
  });

  test.describe("attendance", () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/rooms/abc-def-123#tab=history");
      await expect(page.getByTestId("room-history-item")).not.toHaveCount(0);
      await expect(
        page.getByTestId("room-history-attendance-dialog"),
      ).toHaveCount(0);
    });

    test("shows the attendance loading state", async ({ page }) => {
      const getMeetingAttendanceApiMock = await mockApiRequest(
        page,
        "GET",
        "meetings/3a3e504a-d2c4-431c-8ca1-a62598e66761/attendance",
        {
          path: "tests/Playwright/test-data/roomHistoryAttendance.json",
          hold: true,
        },
      );

      await page
        .getByTestId("room-history-item")
        .nth(4)
        .getByTestId("room-history-attendance-button")
        .click();

      const dialog = page.getByTestId("room-history-attendance-dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(
        'meetings.stats.modal_title_{"room":"Meeting One"}',
      );
      await expect(dialog).toContainText(
        "06/18/2021, 09:12 - 06/18/2021, 09:15",
      );
      await expect(dialog).toContainText("meetings.stats.no_breakout_support");

      // Check loading
      await expect(dialog.getByTestId("overlay")).toBeVisible();
      await expect(dialog.locator(".fa-solid.fa-circle-notch")).toBeVisible();
      await getMeetingAttendanceApiMock.waitForRequest();
      await getMeetingAttendanceApiMock.release();

      // Check that overlay is hidden
      await expect(dialog.getByTestId("overlay")).toHaveCount(0);
      await expect(
        dialog.getByTestId("room-history-attendance-loading-icon"),
      ).toHaveCount(0);
    });

    test.describe("with attendance", () => {
      test.beforeEach(async ({ page }) => {
        await mockApiRequest(
          page,
          "GET",
          "meetings/3a3e504a-d2c4-431c-8ca1-a62598e66761/attendance",
          {
            path: "tests/Playwright/test-data/roomHistoryAttendance.json",
          },
        );
        await page
          .getByTestId("room-history-item")
          .nth(4)
          .getByTestId("room-history-attendance-button")
          .click();
        await expect(
          page
            .getByTestId("room-history-attendance-dialog")
            .getByTestId("room-history-attendance-item"),
        ).toHaveCount(2);
      });

      test("shows attendance details and the download link", async ({
        page,
        baseURL,
      }) => {
        await test.step("show attendance", async () => {
          const items = page
            .getByTestId("room-history-attendance-dialog")
            .getByTestId("room-history-attendance-item");

          const first = items
            .nth(0)
            .getByTestId("room-history-attendance-item-cell");
          await expect(first).toHaveCount(4);
          await expect(first.nth(0)).toHaveText("John Doe");
          await expect(first.nth(1)).toHaveText("---");
          await expect(first.nth(2)).toHaveText(
            'meetings.attendance.duration_minute_{"duration":4}',
          );
          await expect(first.nth(3)).toHaveText(
            '06/18/2021, 09:41 - 06/18/2021, 09:45 (meetings.attendance.duration_minute_{"duration":4})',
          );

          const second = items
            .nth(1)
            .getByTestId("room-history-attendance-item-cell");
          await expect(second).toHaveCount(4);
          await expect(second.nth(0)).toHaveText("Max Doe");
          await expect(second.nth(1)).toHaveText("max.doe@domain.tld");
          await expect(second.nth(2)).toHaveText(
            'meetings.attendance.duration_minute_{"duration":33}',
          );
          await expect(second.nth(3)).toHaveText(
            '06/18/2021, 09:13 - 06/18/2021, 09:42 (meetings.attendance.duration_minute_{"duration":28})' +
              '06/18/2021, 09:44 - 06/18/2021, 09:49 (meetings.attendance.duration_minute_{"duration":5})',
          );
        });

        await test.step("download button", async () => {
          const download = page
            .getByTestId("room-history-attendance-dialog")
            .locator('a[data-test="room-history-attendance-download-button"]');
          await expect(download).toHaveAttribute(
            "href",
            `${baseURL}/download/attendance/3a3e504a-d2c4-431c-8ca1-a62598e66761`,
          );
          await expect(download).toHaveAttribute("target", "_blank");
        });
      });

      test("searches attendance records", async ({ page }) => {
        const dialog = page.getByTestId("room-history-attendance-dialog");
        const items = dialog.getByTestId("room-history-attendance-item");
        const search = dialog.getByTestId("room-history-attendance-search");

        await search.locator("input").fill("Max");
        await search.locator("button").click();

        await expect(items).toHaveCount(1);
        await expect(items.nth(0)).toContainText("Max Doe");

        await search.locator("input").pressSequentially("x");
        await search.locator("input").press("Enter");

        await expect(items).toHaveCount(0);
        await expect(
          dialog.getByText("meetings.attendance.no_data_filtered"),
        ).toBeVisible();

        // Clear search
        await search.locator("input").clear();
        await search.locator("button").click();

        await expect(items).toHaveCount(2);
        await expect(items.nth(0)).toContainText("John Doe");
        await expect(items.nth(1)).toContainText("Max Doe");
      });
    });

    test("no attendance", async ({ page }) => {
      const getMeetingAttendanceApiMock = await mockApiRequest(
        page,
        "GET",
        "meetings/3a3e504a-d2c4-431c-8ca1-a62598e66761/attendance",
        {
          status: 200,
          json: { data: [] },
        },
      );

      await page
        .getByTestId("room-history-item")
        .nth(4)
        .getByTestId("room-history-attendance-button")
        .click();
      await getMeetingAttendanceApiMock.waitForRequest();

      const dialog = page.getByTestId("room-history-attendance-dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText("meetings.attendance.no_data");
      await expect(
        dialog.getByTestId("room-history-attendance-item"),
      ).toHaveCount(0);
    });

    test("close dialog", async ({ page }) => {
      await mockApiRequest(
        page,
        "GET",
        "meetings/3a3e504a-d2c4-431c-8ca1-a62598e66761/attendance",
        {
          path: "tests/Playwright/test-data/roomHistoryAttendance.json",
        },
      );
      await page
        .getByTestId("room-history-item")
        .nth(4)
        .getByTestId("room-history-attendance-button")
        .click();
      await expect(
        page.getByTestId("room-history-attendance-dialog"),
      ).toBeVisible();

      await page.getByTestId("dialog-header-close-button").click();
      await expect(
        page.getByTestId("room-history-attendance-dialog"),
      ).toHaveCount(0);
    });

    test("500 error shows a toast in the attendance dialog", async ({
      page,
    }) => {
      const getMeetingAttendanceApiMock = await mockApiRequest(
        page,
        "GET",
        "meetings/3a3e504a-d2c4-431c-8ca1-a62598e66761/attendance",
        serverError(),
      );

      await page
        .getByTestId("room-history-item")
        .nth(4)
        .getByTestId("room-history-attendance-button")
        .click();
      await getMeetingAttendanceApiMock.waitForRequest();

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);

      // Close dialog
      await page.getByTestId("dialog-header-close-button").click();
      await expect(
        page.getByTestId("room-history-attendance-dialog"),
      ).toHaveCount(0);
    });

    for (const { name, status, message } of [
      {
        name: "meeting not ended",
        status: 469,
        message:
          "The attendance logs are not yet available for this meeting as it has not yet ended.",
      },
      {
        name: "attendance disabled",
        status: 470,
        message: "Attendance logging was not active at this meeting.",
      },
    ]) {
      test(`${status} error closes the attendance dialog and reloads history (${name})`, async ({
        page,
        getRoomMeetingsApiMock,
      }) => {
        const getMeetingAttendanceApiMock = await mockApiRequest(
          page,
          "GET",
          "meetings/3a3e504a-d2c4-431c-8ca1-a62598e66761/attendance",
          {
            status,
            json: { message },
          },
        );
        const historyCount = getRoomMeetingsApiMock.requests.length;

        await page
          .getByTestId("room-history-item")
          .nth(4)
          .getByTestId("room-history-attendance-button")
          .click();
        await getMeetingAttendanceApiMock.waitForRequest();

        await expectToastAndClose(page, [
          `app.flash.server_error.message_{"message":"${message}"}`,
          `app.flash.server_error.error_code_{"statusCode":${status}}`,
        ]);

        // Check if dialog is closed and meeting list is reloaded
        await expect(
          page.getByTestId("room-history-attendance-dialog"),
        ).toHaveCount(0);
        await getRoomMeetingsApiMock.waitForRequest(historyCount + 1);
      });
    }

    test("404 error closes the attendance dialog and reloads history", async ({
      page,
      getRoomMeetingsApiMock,
    }) => {
      const getMeetingAttendanceApiMock = await mockApiRequest(
        page,
        "GET",
        "meetings/3a3e504a-d2c4-431c-8ca1-a62598e66761/attendance",
        modelNotFound("meeting", ["3a3e504a-d2c4-431c-8ca1-a62598e66761"]),
      );
      const historyCount = getRoomMeetingsApiMock.requests.length;

      await page
        .getByTestId("room-history-item")
        .nth(4)
        .getByTestId("room-history-attendance-button")
        .click();
      await getMeetingAttendanceApiMock.waitForRequest();

      await expectToastAndClose(page, [
        'app.flash.model_not_found.title_{"model":"app.model.meeting"}',
        'app.flash.model_not_found.details_{"ids":"3a3e504a-d2c4-431c-8ca1-a62598e66761"}',
      ]);

      // Check if dialog is closed and meeting list is reloaded
      await expect(
        page.getByTestId("room-history-attendance-dialog"),
      ).toHaveCount(0);
      await getRoomMeetingsApiMock.waitForRequest(historyCount + 1);
    });

    test("401 error requests authentication for meeting attendance", async ({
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
          "GET",
          "meetings/3a3e504a-d2c4-431c-8ca1-a62598e66761/attendance",
          { status: 401 },
        ),
        roomTabName: "history",
        triggerRequestActions: (page) =>
          page
            .getByTestId("room-history-item")
            .nth(4)
            .getByTestId("room-history-attendance-button")
            .click(),
      });
    });
  });
});
