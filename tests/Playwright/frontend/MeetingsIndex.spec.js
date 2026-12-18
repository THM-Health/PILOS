import { mergeTests } from "@playwright/test";
import { test as meetingControllerTest } from "../support/fixtures/meetingController.js";
import { test as roomControllerTest } from "../support/fixtures/roomController.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";
import {
  testVisitAsUnauthenticated,
  expectLoginRedirect,
} from "../support/authRedirects.js";

import { getRequestQuery } from "../support/api.js";
import { readTestData } from "../support/testData.js";
import { expectActivePage } from "../support/assertions.js";

const test = mergeTests(meetingControllerTest, roomControllerTest);

test.use({ authenticated: true });

test.describe("Meetings index", () => {
  test.beforeEach(async ({ currentUserResponse }) => {
    currentUserResponse.data.permissions = [
      "rooms.viewAny",
      "meetings.viewAny",
    ];
  });

  test("redirects unauthenticated users to login", async ({ page }) => {
    await testVisitAsUnauthenticated(page, "/meetings");
  });

  test("redirects to the home page without permission to view meetings", async ({
    page,
    currentUserResponse,
  }) => {
    currentUserResponse.data.permissions = [];

    await page.goto("/meetings");

    await expectToastAndClose(page, "app.flash.unauthorized");

    // Check if the welcome page is shown
    await expect(page).toHaveURL((url) => url.pathname === "/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "home.title",
    );
  });

  test.describe("loading", () => {
    test("shows the loading state while loading meetings", async ({
      page,
      meetingsResponse,
      getMeetingsApiMock,
    }) => {
      getMeetingsApiMock.respondWith({ json: meetingsResponse, hold: true });

      await page.goto("/meetings");

      await expect(
        page.getByRole("heading", { name: "meetings.currently_running" }),
      ).toBeVisible();

      const search = page.getByTestId("meeting-search");
      await expect(search.locator("input")).toBeDisabled();
      await expect(search.getByRole("button")).toBeDisabled();
      await expect(page.getByTestId("meetings-reload-button")).toBeDisabled();
      await expect(page.getByTestId("overlay")).toBeVisible();

      await getMeetingsApiMock.release();
      await expect(page.getByTestId("overlay")).toBeHidden();
      await expect(search.locator("input")).toBeEnabled();
      await expect(search.getByRole("button")).toBeEnabled();
      await expect(page.getByTestId("meetings-reload-button")).toBeEnabled();
    });

    test("shows the loading state during reload", async ({
      page,
      meetingsResponse,
      getMeetingsApiMock,
    }) => {
      await page.goto("/meetings");
      await expect(page.getByTestId("meeting-item")).toHaveCount(3);

      getMeetingsApiMock.respondWith({ json: meetingsResponse, hold: true });

      await page.getByTestId("meetings-reload-button").click();

      await expect(page.getByTestId("overlay")).toBeVisible();

      const search = page.getByTestId("meeting-search");
      await expect(search.locator("input")).toBeDisabled();
      await expect(search.getByRole("button")).toBeDisabled();
      await expect(page.getByTestId("meetings-reload-button")).toBeDisabled();

      const firstItem = page.getByTestId("meeting-item").first();
      await expect(
        firstItem.locator('button[data-test="meeting-view-room-button"]'),
      ).toBeDisabled();

      await getMeetingsApiMock.release();

      // Check that overlay is hidden after reload
      await expect(page.getByTestId("overlay")).toBeHidden();
      await expect(search.locator("input")).toBeEnabled();
      await expect(search.getByRole("button")).toBeEnabled();
      await expect(page.getByTestId("meetings-reload-button")).toBeEnabled();

      const viewButton = firstItem.locator(
        'a[data-test="meeting-view-room-button"]',
      );
      await expect(viewButton).toBeVisible();
      await expect(viewButton).toHaveAttribute("href", "/rooms/abc-def-123");
    });
  });

  test.describe("table", () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/meetings");
      await expect(page.getByTestId("meeting-item")).toHaveCount(3);
    });

    test("shows headers and meeting data with and without statistics", async ({
      page,
    }) => {
      const search = page.getByTestId("meeting-search");

      await expect(page.getByTestId("meeting-item")).toHaveCount(3);
      await expect(search.locator("input")).toBeEnabled();
      await expect(search.getByRole("button")).toBeEnabled();
      await expect(page.getByTestId("meetings-reload-button")).toBeEnabled();
      await expect(page.getByTestId("overlay")).toBeHidden();

      await test.step("headers", async () => {
        const headers = page.getByTestId("meeting-header-cell");
        await expect(headers).toHaveCount(9);

        await expect(headers.nth(0)).toHaveText("meetings.start");
        await expect(headers.nth(1)).toHaveText("rooms.name");
        await expect(headers.nth(2)).toHaveText("meetings.owner");
        await expect(headers.nth(3)).toHaveText("app.server");
        await expect(headers.nth(8)).toHaveText("app.actions");

        const iconHeaders = [
          [4, "fa-users", "meetings.participant_count"],
          [5, "fa-headphones", "meetings.listener_count"],
          [6, "fa-microphone", "meetings.voice_participant_count"],
          [7, "fa-video", "meetings.video_count"],
        ];
        for (const [index, icon, label] of iconHeaders) {
          const icons = headers.nth(index).locator(`.${icon}`);
          await expect(icons).toBeVisible();
          await expect(icons).toHaveAttribute("aria-hidden", "true");
          await expect(headers.nth(index).locator(".sr-only")).toHaveText(
            label,
          );
        }
      });

      await test.step("Meeting One", async () => {
        const cells = page
          .getByTestId("meeting-item")
          .nth(0)
          .getByTestId("meeting-item-cell");
        await expect(cells).toHaveCount(9);
        await expect(cells).toHaveText([
          "02/12/2021, 19:09",
          "Meeting One",
          "John Doe",
          "Server 01",
          "10",
          "5",
          "5",
          "3",
          "",
        ]);
        await expect(
          cells.nth(8).getByTestId("meeting-view-room-button"),
        ).toBeVisible();
        await expect(
          cells.nth(8).getByTestId("meeting-view-room-button"),
        ).toHaveAttribute("href", "/rooms/abc-def-123");
      });

      await test.step("Meeting Two", async () => {
        const cells = page
          .getByTestId("meeting-item")
          .nth(1)
          .getByTestId("meeting-item-cell");
        await expect(cells).toHaveCount(9);
        await expect(cells).toHaveText([
          "02/12/2021, 19:10",
          "Meeting Two",
          "Max Doe",
          "Server 02",
          "50",
          "30",
          "20",
          "10",
          "",
        ]);
        await expect(
          cells.nth(8).getByTestId("meeting-view-room-button"),
        ).toBeVisible();
        await expect(
          cells.nth(8).getByTestId("meeting-view-room-button"),
        ).toHaveAttribute("href", "/rooms/def-abc-123");
      });

      await test.step("Meeting Three without statistics", async () => {
        const cells = page
          .getByTestId("meeting-item")
          .nth(2)
          .getByTestId("meeting-item-cell");
        await expect(cells).toHaveCount(9);
        await expect(cells.nth(0)).toHaveText("02/12/2021, 18:14");
        await expect(cells.nth(1)).toHaveText("Meeting Three");
        await expect(cells.nth(2)).toHaveText("John Doe");
        await expect(cells.nth(3)).toHaveText("Server 01");
        for (const index of [4, 5, 6, 7]) {
          await expect(cells.nth(index)).toContainText("---");
        }
        await expect(
          cells.nth(8).getByTestId("meeting-view-room-button"),
        ).toBeVisible();
        await expect(
          cells.nth(8).getByTestId("meeting-view-room-button"),
        ).toHaveAttribute("href", "/rooms/def-abc-456");
      });
    });

    test("opens the meeting's room", async ({ page }) => {
      const item = page.getByTestId("meeting-item").nth(0);
      await expect(item).toContainText("02/12/2021, 19:09");
      await expect(item).toContainText("Meeting One");
      await item.getByTestId("meeting-view-room-button").click();

      // Check that redirect worked
      await expect(page).toHaveURL(/\/rooms\/abc-def-123/);
      await expect(page).not.toHaveURL(/\/meetings/);
    });
  });

  test.describe("loading errors", () => {
    test("500 error offers retry after the initial load fails", async ({
      page,
      getMeetingsApiMock,
    }) => {
      getMeetingsApiMock.respondWith({
        status: 500,
        json: { message: "Test" },
      });

      await page.goto("/meetings");

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);

      // Overlay is shown, components are not disabled
      await expect(page.getByTestId("overlay")).toBeVisible();
      const search = page.getByTestId("meeting-search");
      await expect(search.locator("input")).toBeEnabled();
      await expect(search.getByRole("button")).toBeEnabled();
      await expect(page.getByTestId("meetings-reload-button")).toBeEnabled();

      // Reload with correct data

      getMeetingsApiMock.respondWithPage({
        currentPage: 1,
        lastPage: 3,
      });

      const retryButton = page.getByTestId("loading-retry-button");
      await expect(retryButton).toContainText("app.reload");
      await retryButton.click();

      await expect(page.getByTestId("overlay")).toBeHidden();
      await expect(retryButton).toBeHidden();

      const items = page.getByTestId("meeting-item");
      await expect(items).toHaveCount(1);
      await expect(items.nth(0)).toContainText("02/12/2021, 19:09");
      await expect(items.nth(0)).toContainText("Meeting One");
    });

    test("500 error shows retry state after changing the page and reloads successfully", async ({
      page,
      getMeetingsApiMock,
    }) => {
      getMeetingsApiMock.respondWithPage({
        currentPage: 1,
        lastPage: 3,
      });
      await page.goto("/meetings");
      await expect(page.getByTestId("meeting-item")).toHaveCount(1);

      // Switch to next page with general error
      getMeetingsApiMock.respondWith({
        status: 500,
        json: { message: "Test" },
      });
      const request = getMeetingsApiMock.waitForNextRequest();
      await page.getByTestId("paginator-next-button").nth(1).click();
      expect(getRequestQuery(await request)).toMatchObject({ page: "2" });

      await expectToastAndClose(page, [
        'app.flash.server_error.message_{"message":"Test"}',
        'app.flash.server_error.error_code_{"statusCode":500}',
      ]);

      // Overlay is shown, components are not disabled
      await expect(page.getByTestId("overlay")).toBeVisible();
      const search = page.getByTestId("meeting-search");
      await expect(search.locator("input")).toBeEnabled();
      await expect(search.getByRole("button")).toBeEnabled();
      await expect(page.getByTestId("meetings-reload-button")).toBeEnabled();

      // Reload with correct data, the page is reset

      getMeetingsApiMock.respondWithPage({
        currentPage: 1,
        lastPage: 3,
      });
      const retryButton = page.getByTestId("loading-retry-button");
      await expect(retryButton).toContainText("app.reload");
      const reloadRequest = getMeetingsApiMock.waitForNextRequest();
      await retryButton.click();
      expect(getRequestQuery(await reloadRequest)).toMatchObject({ page: "1" });

      await expect(page.getByTestId("overlay")).toBeHidden();

      const items = page.getByTestId("meeting-item");
      await expect(items).toHaveCount(1);
      await expect(items.nth(0)).toContainText("02/12/2021, 19:09");
      await expect(items.nth(0)).toContainText("Meeting One");
      await expectActivePage(page, 0);
    });

    test("401 error redirects to login on page change", async ({
      page,
      getMeetingsApiMock,
    }) => {
      getMeetingsApiMock.respondWithPage({
        currentPage: 1,
        lastPage: 3,
      });
      await page.goto("/meetings");
      await expect(page.getByTestId("meeting-item")).toHaveCount(1);

      getMeetingsApiMock.respondWith({ status: 401 });
      await page.getByTestId("paginator-next-button").nth(1).click();

      await expectLoginRedirect(page, "/meetings");
    });

    test("401 error redirects to login on initial load", async ({
      page,
      getMeetingsApiMock,
    }) => {
      getMeetingsApiMock.respondWith({ status: 401 });
      await page.goto("/meetings");

      await expectLoginRedirect(page, "/meetings");
    });
  });

  test("returns to the first page when the requested page is out of range", async ({
    page,
    getMeetingsApiMock,
  }) => {
    getMeetingsApiMock.respondWithPage({
      currentPage: 1,
      lastPage: 2,
      meta: { total: 2 },
    });
    await page.goto("/meetings");
    await expect(page.getByTestId("meeting-item")).toHaveCount(1);

    // Switch to next page but respond with no meetings on second page, then with both meetings on the first page
    const emptyPage = readTestData("meetings.json");
    emptyPage.data = [];
    Object.assign(emptyPage.meta, {
      current_page: 2,
      from: null,
      per_page: 2,
      to: null,
      total: 2,
      total_no_filter: 2,
    });
    const firstPage = readTestData("meetings.json");
    firstPage.data = firstPage.data.slice(0, 2);
    Object.assign(firstPage.meta, {
      per_page: 2,
      to: 2,
      total: 2,
      total_no_filter: 2,
    });
    const meetingsRequestsAfterChange = getMeetingsApiMock.respondWithSequence([
      { json: emptyPage },
      { json: firstPage },
    ]);

    await page.getByTestId("paginator-next-button").nth(1).click();

    // First request is for page 2, then the page is reset
    await expect(meetingsRequestsAfterChange).toHaveReceivedRequest(
      { query: { page: "2" } },
      { nth: 1 },
    );
    await expect(meetingsRequestsAfterChange).toHaveReceivedRequest(
      { query: { page: "1" } },
      { nth: 2 },
    );

    await expect(page.getByTestId("paginator-page")).toHaveCount(1);
    await expectActivePage(page, 0);
  });

  test.describe("search", () => {
    test("requests the first page without a search query", async ({
      page,
      getMeetingsApiMock,
    }) => {
      const request = getMeetingsApiMock.waitForNextRequest();
      await page.goto("/meetings");

      const query = getRequestQuery(await request);
      expect(query.query).toBeUndefined();
      expect(query).toMatchObject({ page: "1" });
      await expect(
        page.getByTestId("meeting-search").locator("input"),
      ).toHaveValue("");
    });

    test("shows an empty result when no meetings match the search", async ({
      page,
      getMeetingsApiMock,
    }) => {
      await page.goto("/meetings");
      await expect(page.getByTestId("meeting-item")).toHaveCount(3);

      getMeetingsApiMock.respondWithNoSearchResults();

      const request = getMeetingsApiMock.waitForNextRequest();
      const search = page.getByTestId("meeting-search");
      await search.locator("input").fill("Test");
      await search.getByRole("button").click();

      const query = getRequestQuery(await request);
      expect(query.query).toBe("Test");
      expect(query).toMatchObject({ page: "1" });

      await expect(page.getByText("meetings.no_data_filtered")).toBeVisible();
      await expect(page.getByTestId("meeting-item")).toHaveCount(0);
    });

    test("shows an empty list when searching for meetings with Enter", async ({
      page,
      getMeetingsApiMock,
    }) => {
      await page.goto("/meetings");
      await expect(page.getByTestId("meeting-item")).toHaveCount(3);

      getMeetingsApiMock.respondWithNoItems();

      const request = getMeetingsApiMock.waitForNextRequest();
      const input = page.getByTestId("meeting-search").locator("input");
      await input.fill("Test2");
      await input.press("Enter");

      const query = getRequestQuery(await request);
      expect(query.query).toBe("Test2");
      expect(query).toMatchObject({ page: "1" });

      await expect(
        page.getByText("meetings.no_data", { exact: true }),
      ).toBeVisible();
      await expect(page.getByTestId("meeting-item")).toHaveCount(0);
    });

    test.describe("with paginated search results", () => {
      test.beforeEach(async ({ page, getMeetingsApiMock }) => {
        await page.goto("/meetings");
        await expect(page.getByTestId("meeting-item")).toHaveCount(3);

        getMeetingsApiMock.respondWithPage({
          currentPage: 1,
          lastPage: 2,
          meta: { total: 2 },
        });

        const search = page.getByTestId("meeting-search");
        await search.locator("input").fill("Meeting");
        const request = getMeetingsApiMock.waitForNextResponse();
        await search.getByRole("button").click();
        expect(getRequestQuery(await request)).toMatchObject({
          query: "Meeting",
          page: "1",
        });
        await expect(page.getByTestId("paginator-page")).toHaveCount(2);
      });

      test("shows the first page of matching meetings", async ({ page }) => {
        const items = page.getByTestId("meeting-item");
        await expect(items).toHaveCount(1);
        await expect(items.nth(0)).toContainText("02/12/2021, 19:09");
        await expect(items.nth(0)).toContainText("Meeting One");
        await expectActivePage(page, 0);
      });

      test("keeps the search query when changing the page", async ({
        page,
        getMeetingsApiMock,
      }) => {
        getMeetingsApiMock.respondWithPage({
          currentPage: 2,
          lastPage: 2,
          meta: { total: 2 },
        });

        const request = getMeetingsApiMock.waitForNextRequest();
        // nth(1) needed because there are two paginator components (small and larger devices)
        await page.getByTestId("paginator-next-button").nth(1).click();

        const query = getRequestQuery(await request);
        expect(query.query).toBe("Meeting");
        expect(query).toMatchObject({ page: "2" });

        await expect(
          page.getByTestId("meeting-search").locator("input"),
        ).toHaveValue("Meeting");
        await expectActivePage(page, 1);

        const items = page.getByTestId("meeting-item");
        await expect(items).toHaveCount(1);
        await expect(items.nth(0)).toContainText("02/12/2021, 19:10");
        await expect(items.nth(0)).toContainText("Meeting Two");
      });

      test("resets the page when changing the search query", async ({
        page,
        getMeetingsApiMock,
      }) => {
        getMeetingsApiMock.respondWithPage({
          currentPage: 2,
          lastPage: 2,
          meta: { total: 2 },
        });
        await page.getByTestId("paginator-next-button").nth(1).click();
        await expectActivePage(page, 1);

        getMeetingsApiMock.respondWithPage({
          currentPage: 1,
          lastPage: 2,
          meta: { total: 2 },
        });

        const request = getMeetingsApiMock.waitForNextRequest();
        const search = page.getByTestId("meeting-search");
        await search.locator("input").fill("Meet");
        await search.getByRole("button").click();

        const query = getRequestQuery(await request);
        expect(query.query).toBe("Meet");
        expect(query).toMatchObject({ page: "1" });

        await expectActivePage(page, 0);
      });
    });
  });

  test.describe("sorting", () => {
    test("shows sortable columns and uses the default sorting", async ({
      page,
      getMeetingsApiMock,
    }) => {
      const request = getMeetingsApiMock.waitForNextRequest();
      await page.goto("/meetings");
      expect(getRequestQuery(await request)).toMatchObject({
        page: "1",
        sort_by: "start",
        sort_direction: "asc",
      });

      const headers = page.getByTestId("meeting-header-cell");
      await expect(headers).toHaveCount(9);

      await expect(headers.nth(0)).toHaveText("meetings.start");
      await expect(headers.nth(0)).toHaveAttribute(
        "data-p-sortable-column",
        "true",
      );
      await expect(headers.nth(0)).toHaveAttribute("data-p-sorted", "true");

      const notSortable = [
        [1, "rooms.name"],
        [2, "meetings.owner"],
        [3, "app.server"],
        [8, "app.actions"],
      ];
      for (const [index, text] of notSortable) {
        await expect(headers.nth(index)).toHaveText(text);
        await expect(headers.nth(index)).not.toHaveAttribute(
          "data-p-sortable-column",
          "true",
        );
      }

      for (const index of [4, 5, 6, 7]) {
        await expect(headers.nth(index)).toHaveAttribute(
          "data-p-sortable-column",
          "true",
        );
        await expect(headers.nth(index)).toHaveAttribute(
          "data-p-sorted",
          "false",
        );
      }
    });

    test.describe("with the default sort order", () => {
      test.beforeEach(async ({ page }) => {
        await page.goto("/meetings");
        await expect(page.getByTestId("meeting-item").first()).toBeVisible();
      });

      test("sorts meetings by participant count", async ({
        page,
        getMeetingsApiMock,
      }) => {
        getMeetingsApiMock.respondWithPage({
          currentPage: 1,
          lastPage: 3,
        });

        const headers = page.getByTestId("meeting-header-cell");
        const request = getMeetingsApiMock.waitForNextRequest();
        await headers.nth(4).click();

        expect(getRequestQuery(await request)).toMatchObject({
          page: "1",
          sort_by: "room.participant_count",
          sort_direction: "asc",
        });

        await expect(headers.nth(0)).toHaveAttribute("data-p-sorted", "false");
        await expect(headers.nth(4)).toHaveAttribute("data-p-sorted", "true");

        const items = page.getByTestId("meeting-item");
        await expect(items).toHaveCount(1);
        await expect(items.nth(0)).toContainText("02/12/2021, 19:09");
        await expect(items.nth(0)).toContainText("Meeting One");

        await expect(page.getByTestId("paginator-page")).toHaveCount(3);
        await expectActivePage(page, 0);
      });

      test("keeps the sorting when changing the page", async ({
        page,
        getMeetingsApiMock,
      }) => {
        getMeetingsApiMock.respondWithPage({
          currentPage: 1,
          lastPage: 3,
        });
        const headers = page.getByTestId("meeting-header-cell");
        await headers.nth(4).click();
        await expect(headers.nth(4)).toHaveAttribute("data-p-sorted", "true");

        getMeetingsApiMock.respondWithPage({
          currentPage: 2,
          lastPage: 3,
        });

        const request = getMeetingsApiMock.waitForNextRequest();
        await page.getByTestId("paginator-next-button").nth(1).click();

        expect(getRequestQuery(await request)).toMatchObject({
          page: "2",
          sort_by: "room.participant_count",
          sort_direction: "asc",
        });

        await expectActivePage(page, 1);
        await expect(headers.nth(4)).toHaveAttribute("data-p-sorted", "true");
        await expect(headers.nth(4)).toHaveAttribute("aria-sort", "ascending");

        const items = page.getByTestId("meeting-item");
        await expect(items).toHaveCount(1);
        await expect(items.nth(0)).toContainText("02/12/2021, 19:10");
        await expect(items.nth(0)).toContainText("Meeting Two");
      });

      test("resets the page when changing the sort direction", async ({
        page,
        getMeetingsApiMock,
      }) => {
        getMeetingsApiMock.respondWithPage({
          currentPage: 1,
          lastPage: 3,
        });
        const headers = page.getByTestId("meeting-header-cell");
        await headers.nth(4).click();
        await expect(headers.nth(4)).toHaveAttribute("aria-sort", "ascending");

        getMeetingsApiMock.respondWithPage({
          currentPage: 2,
          lastPage: 3,
        });
        await page.getByTestId("paginator-next-button").nth(1).click();
        await expectActivePage(page, 1);

        getMeetingsApiMock.respondWithPage({
          currentPage: 1,
          lastPage: 3,
        });
        const request = getMeetingsApiMock.waitForNextRequest();
        await headers.nth(4).click();

        expect(getRequestQuery(await request)).toMatchObject({
          page: "1",
          sort_by: "room.participant_count",
          sort_direction: "desc",
        });

        await expectActivePage(page, 0);
        await expect(headers.nth(0)).toHaveAttribute("data-p-sorted", "false");
        await expect(headers.nth(4)).toHaveAttribute("data-p-sorted", "true");
        await expect(headers.nth(4)).toHaveAttribute("aria-sort", "descending");

        const items = page.getByTestId("meeting-item");
        await expect(items).toHaveCount(1);
        await expect(items.nth(0)).toContainText("02/12/2021, 19:09");
        await expect(items.nth(0)).toContainText("Meeting One");
      });

      test("keeps the listener count sorting when changing the page", async ({
        page,
        getMeetingsApiMock,
      }) => {
        getMeetingsApiMock.respondWithPage({
          currentPage: 1,
          lastPage: 3,
        });
        const headers = page.getByTestId("meeting-header-cell");
        await headers.nth(4).click();
        await expect(headers.nth(4)).toHaveAttribute("data-p-sorted", "true");

        const sortRequest = getMeetingsApiMock.waitForNextRequest();
        await headers.nth(5).click();

        expect(getRequestQuery(await sortRequest)).toMatchObject({
          page: "1",
          sort_by: "room.listener_count",
          sort_direction: "asc",
        });
        await expect(headers.nth(4)).toHaveAttribute("data-p-sorted", "false");
        await expect(headers.nth(5)).toHaveAttribute("data-p-sorted", "true");
        await expect(headers.nth(5)).toHaveAttribute("aria-sort", "ascending");

        getMeetingsApiMock.respondWithPage({
          currentPage: 2,
          lastPage: 3,
        });
        const pageRequest = getMeetingsApiMock.waitForNextRequest();
        await page.getByTestId("paginator-next-button").nth(1).click();

        expect(getRequestQuery(await pageRequest)).toMatchObject({
          page: "2",
          sort_by: "room.listener_count",
          sort_direction: "asc",
        });

        await expectActivePage(page, 1);
        await expect(headers.nth(5)).toHaveAttribute("data-p-sorted", "true");
        await expect(headers.nth(5)).toHaveAttribute("aria-sort", "ascending");

        const items = page.getByTestId("meeting-item");
        await expect(items).toHaveCount(1);
        await expect(items.nth(0)).toContainText("02/12/2021, 19:10");
        await expect(items.nth(0)).toContainText("Meeting Two");
      });

      test("resets the page when changing the sort type", async ({
        page,
        getMeetingsApiMock,
      }) => {
        getMeetingsApiMock.respondWithPage({
          currentPage: 1,
          lastPage: 3,
        });
        const headers = page.getByTestId("meeting-header-cell");
        await headers.nth(5).click();
        await expect(headers.nth(5)).toHaveAttribute("data-p-sorted", "true");

        getMeetingsApiMock.respondWithPage({
          currentPage: 2,
          lastPage: 3,
        });
        await page.getByTestId("paginator-next-button").nth(1).click();
        await expectActivePage(page, 1);

        getMeetingsApiMock.respondWithPage({
          currentPage: 1,
          lastPage: 3,
        });
        const request = getMeetingsApiMock.waitForNextRequest();
        await headers.nth(6).click();

        expect(getRequestQuery(await request)).toMatchObject({
          page: "1",
          sort_by: "room.voice_participant_count",
          sort_direction: "asc",
        });

        await expectActivePage(page, 0);
        await expect(headers.nth(5)).toHaveAttribute("data-p-sorted", "false");
        await expect(headers.nth(6)).toHaveAttribute("data-p-sorted", "true");
        await expect(headers.nth(6)).toHaveAttribute("aria-sort", "ascending");
      });

      test("sorts meetings by video count", async ({
        page,
        getMeetingsApiMock,
      }) => {
        const headers = page.getByTestId("meeting-header-cell");
        await headers.nth(6).click();
        await expect(headers.nth(6)).toHaveAttribute("data-p-sorted", "true");

        const request = getMeetingsApiMock.waitForNextRequest();
        await headers.nth(7).click();

        expect(getRequestQuery(await request)).toMatchObject({
          page: "1",
          sort_by: "room.video_count",
          sort_direction: "asc",
        });

        await expect(headers.nth(6)).toHaveAttribute("data-p-sorted", "false");
        await expect(headers.nth(7)).toHaveAttribute("data-p-sorted", "true");
        await expect(headers.nth(7)).toHaveAttribute("aria-sort", "ascending");
      });
    });
  });

  test.describe("reload", () => {
    test.beforeEach(async ({ page, getMeetingsApiMock }) => {
      getMeetingsApiMock.respondWithPage({
        currentPage: 1,
        lastPage: 2,
        meta: { total: 2 },
      });
      await page.goto("/meetings");
      await expect(page.getByTestId("meeting-item")).toHaveCount(1);
    });

    test("reloads the first page", async ({ page, getMeetingsApiMock }) => {
      const request = getMeetingsApiMock.waitForNextRequest();
      await page.getByTestId("meetings-reload-button").click();
      expect(getRequestQuery(await request)).toMatchObject({ page: "1" });

      await expectActivePage(page, 0);

      const items = page.getByTestId("meeting-item");
      await expect(items).toHaveCount(1);
      await expect(items.nth(0)).toContainText("02/12/2021, 19:09");
      await expect(items.nth(0)).toContainText("Meeting One");
    });

    test("keeps the current page on reload", async ({
      page,
      getMeetingsApiMock,
    }) => {
      getMeetingsApiMock.respondWithPage({
        currentPage: 2,
        lastPage: 2,
        meta: { total: 2 },
      });
      await page.getByTestId("paginator-next-button").nth(1).click();
      await expectActivePage(page, 1);

      const request = getMeetingsApiMock.waitForNextRequest();
      await page.getByTestId("meetings-reload-button").click();
      expect(getRequestQuery(await request)).toMatchObject({ page: "2" });

      await expectActivePage(page, 1);

      const items = page.getByTestId("meeting-item");
      await expect(items).toHaveCount(1);
      await expect(items.nth(0)).toContainText("02/12/2021, 19:10");
      await expect(items.nth(0)).toContainText("Meeting Two");
    });
  });
});
