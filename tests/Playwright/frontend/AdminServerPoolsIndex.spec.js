import { mergeTests } from "@playwright/test";
import { test as serverPoolControllerTest } from "../support/fixtures/serverPoolController.js";
import { test as serverControllerTest } from "../support/fixtures/serverController.js";
import { expect } from "../support/test.js";
import { expectToastAndClose } from "../support/assertions.js";
import {
  testVisitAsUnauthenticated,
  expectLoginRedirect,
} from "../support/authRedirects.js";
import { expectAdminBreadcrumbs } from "../support/admin.js";
import { getRequestQuery, serverError, unauthorized } from "../support/api.js";
import { readTestData } from "../support/testData.js";
import { expectActivePage } from "../support/assertions.js";

const test = mergeTests(serverPoolControllerTest, serverControllerTest);

test.use({ authenticated: true });

test.describe("Admin server pools index", () => {
  test.beforeEach(async ({ currentUserResponse }) => {
    currentUserResponse.data.permissions = [
      "admin.view",
      "serverPools.viewAny",
    ];
  });

  test("redirects unauthenticated users to login", async ({ page }) => {
    await testVisitAsUnauthenticated(page, "/admin/server_pools");
  });

  test("redirects to the home page without permission to view server pools", async ({
    page,
    currentUserResponse,
  }) => {
    currentUserResponse.data.permissions = ["admin.view"];

    await page.goto("/admin/server_pools");

    await expectToastAndClose(page, "app.flash.unauthorized");

    // Check if the welcome page is shown
    await expect(page.locator("h1")).toContainText("home.title");
    await expect(page).toHaveURL((url) => url.pathname === "/");
  });

  test.describe("load server pools", () => {
    test("shows initial server pools loading state", async ({
      page,
      serverPoolsResponse,
      getServerPoolsApiMock,
    }) => {
      getServerPoolsApiMock.respondWith({
        json: serverPoolsResponse,
        hold: true,
      });

      await page.goto("/admin/server_pools");

      const search = page.getByTestId("server-pool-search");
      await expect(
        page.getByRole("heading", { name: "admin.title" }),
      ).toBeVisible();
      await expect(search.locator("input")).toBeVisible();
      await expect(search.locator("button")).toBeVisible();
      await expect(search.locator("input")).toBeDisabled();
      await expect(search.locator("button")).toBeDisabled();
      await expect(page.getByTestId("server-pools-add-button")).toHaveCount(0);
      await expect(page.getByTestId("overlay")).toBeVisible();

      await getServerPoolsApiMock.release();

      await expect(page.getByTestId("overlay")).toBeHidden();
      await expect(
        page.getByTestId("server-pool-search").locator("input"),
      ).toBeEnabled();
      await expect(
        page.getByTestId("server-pool-search").locator("button"),
      ).toBeEnabled();
    });

    test("renders the server pool list", async ({ page }) => {
      await page.goto("/admin/server_pools");
      const search = page.getByTestId("server-pool-search");

      await expect(page.getByTestId("overlay")).toBeHidden();
      await expect(search.locator("input")).toBeEnabled();
      await expect(search.locator("button")).toBeEnabled();
      await expect(page.getByTestId("server-pools-add-button")).toHaveCount(0);
      await expect(page.getByTestId("server-pool-item")).toHaveCount(2);

      await test.step("breadcrumb", async () => {
        await expectAdminBreadcrumbs(
          page,
          "admin.breadcrumbs.server_pools.index",
        );
      });

      await test.step("headers", async () => {
        const headers = ["app.model_name", "admin.server_pools.server_count"];
        await expect(page.getByTestId("server-pool-header-cell")).toHaveCount(
          headers.length,
        );
        for (const [index, text] of headers.entries()) {
          await expect(
            page.getByTestId("server-pool-header-cell").nth(index),
          ).toHaveText(text);
        }
      });

      await test.step("server pools are displayed correctly", async () => {
        const items = page.getByTestId("server-pool-item");
        await expect(items).toHaveCount(2);

        const expected = [
          { name: "Test", servers: "2" },
          { name: "Production", servers: "1" },
        ];
        for (const [index, { name, servers }] of expected.entries()) {
          const cells = items.nth(index).getByTestId("server-pool-item-cell");
          await expect(cells.nth(0)).toHaveText(name);
          await expect(cells.nth(1)).toHaveText(servers);
        }
      });
    });
  });

  test.describe("load server pools errors", () => {
    test("500 error shows a retry option for the server-pool list", async ({
      page,
      getServerPoolsApiMock,
      serverPoolsResponse,
    }) => {
      await test.step("error on initial load", async () => {
        getServerPoolsApiMock.respondWith(serverError());

        await page.goto("/admin/server_pools");

        await expectToastAndClose(page, [
          'app.flash.server_error.message_{"message":"Test"}',
          'app.flash.server_error.error_code_{"statusCode":500}',
        ]);

        // Check that overlay is shown and the components are not disabled
        const search = page.getByTestId("server-pool-search");
        await expect(page.getByTestId("overlay")).toBeVisible();
        await expect(search.locator("input")).toBeVisible();
        await expect(search.locator("button")).toBeVisible();
        await expect(search.locator("input")).toBeEnabled();
        await expect(search.locator("button")).toBeEnabled();
        await expect(page.getByTestId("loading-retry-button")).toContainText(
          "app.reload",
        );
      });

      await test.step("reload after error on initial load", async () => {
        getServerPoolsApiMock.respondWithPage({ currentPage: 1, lastPage: 2 });
        getServerPoolsApiMock.respondWith({
          json: serverPoolsResponse,
        });

        const request = getServerPoolsApiMock.waitForNextRequest();
        await page.getByTestId("loading-retry-button").click();
        await request;

        await expect(page.getByTestId("overlay")).toBeHidden();
        await expect(page.getByTestId("loading-retry-button")).toHaveCount(0);
        await expect(page.getByTestId("server-pool-item")).toHaveCount(1);
        await expect(page.getByTestId("server-pool-item")).toContainText(
          "Test",
        );
      });
    });

    test.describe("error when changing the page", () => {
      test.beforeEach(async ({ page, getServerPoolsApiMock }) => {
        getServerPoolsApiMock.respondWithPage({
          currentPage: 1,
          lastPage: 2,
        });
        await page.goto("/admin/server_pools");
        await expect(page.getByTestId("server-pool-item")).toHaveCount(1);
        await expect(page.getByTestId("server-pool-item")).toContainText(
          "Test",
        );
      });

      test("500 error shows a retry option and resets pagination after a page request fails", async ({
        page,
        getServerPoolsApiMock,
        serverPoolsResponse,
      }) => {
        await test.step("shows error and overlay", async () => {
          getServerPoolsApiMock.respondWith(serverError());

          const request = getServerPoolsApiMock.waitForNextRequest();
          // there are two paginator components (first one for small devices, second one for larger devices)
          await page.getByTestId("paginator-next-button").nth(1).click();
          expect(getRequestQuery(await request).page).toBe("2");

          await expectToastAndClose(page, [
            'app.flash.server_error.message_{"message":"Test"}',
            'app.flash.server_error.error_code_{"statusCode":500}',
          ]);

          const search = page.getByTestId("server-pool-search");
          await expect(page.getByTestId("overlay")).toBeVisible();
          await expect(search.locator("input")).toBeVisible();
          await expect(search.locator("button")).toBeVisible();
          await expect(search.locator("input")).toBeEnabled();
          await expect(search.locator("button")).toBeEnabled();
        });

        await test.step("reload resets to the first page", async () => {
          getServerPoolsApiMock.respondWith({
            json: serverPoolsResponse,
          });

          const request = getServerPoolsApiMock.waitForNextRequest();
          await page.getByTestId("loading-retry-button").click();
          expect(getRequestQuery(await request).page).toBe("1");

          await expect(page.getByTestId("overlay")).toBeHidden();
          await expect(page.getByTestId("loading-retry-button")).toHaveCount(0);
          await expect(page.getByTestId("server-pool-item")).toHaveCount(1);
          await expect(page.getByTestId("server-pool-item")).toContainText(
            "Test",
          );
          await expectActivePage(page, 0);
        });
      });

      test("401 error redirects to login during server-pool loading", async ({
        page,
        getServerPoolsApiMock,
      }) => {
        getServerPoolsApiMock.respondWith(unauthorized("Test"));

        await page.getByTestId("paginator-next-button").nth(1).click();

        await expectLoginRedirect(page, "/admin/server_pools");
      });
    });

    test("401 error redirects to login on initial server-pool load", async ({
      page,
      getServerPoolsApiMock,
    }) => {
      getServerPoolsApiMock.respondWith(unauthorized("Test"));

      await page.goto("/admin/server_pools");

      await expectLoginRedirect(page, "/admin/server_pools");
    });
  });

  test("returns to the first page when the requested page is out of range", async ({
    page,
    getServerPoolsApiMock,
  }) => {
    getServerPoolsApiMock.respondWithPage({ currentPage: 1, lastPage: 2 });
    await page.goto("/admin/server_pools");
    await expect(page.getByTestId("server-pool-item")).toHaveCount(1);
    await expect(page.getByTestId("server-pool-item")).toContainText("Test");

    // Switch to next page but respond with no server pools on second page
    const emptyServerPools = readTestData("serverPools.json");
    emptyServerPools.data = [];
    Object.assign(emptyServerPools.meta, {
      current_page: 2,
      from: null,
      per_page: 2,
      to: null,
    });
    getServerPoolsApiMock.respondWith({
      json: emptyServerPools,
      hold: true,
    });

    const secondPageRequest = getServerPoolsApiMock.waitForNextRequest();
    await page.getByTestId("paginator-next-button").nth(1).click();

    // The page is still the same on the first request
    expect(getRequestQuery(await secondPageRequest).page).toBe("2");

    getServerPoolsApiMock.respondWith({
      json: readTestData("serverPools.json"),
    });

    // The second request resets the page
    const resetRequest = getServerPoolsApiMock.waitForNextRequest();
    await getServerPoolsApiMock.release();
    await resetRequest;

    await expect(page.getByTestId("server-pool-item")).toHaveCount(2);
    await expect(page.getByTestId("paginator-page")).toHaveCount(1);
    await expectActivePage(page, 0);
  });

  test.describe("server pool search", () => {
    test("requests the first page without a search query", async ({
      page,
      getServerPoolsApiMock,
    }) => {
      const request = getServerPoolsApiMock.waitForNextRequest();
      await page.goto("/admin/server_pools");

      const query = getRequestQuery(await request);
      expect(query.query).toBeUndefined();
      expect(query.page).toBe("1");
      await expect(
        page.getByTestId("server-pool-search").locator("input"),
      ).toHaveValue("");
    });

    test("shows an empty result when no server pools match the search", async ({
      page,
      serverPoolsResponse,
      getServerPoolsApiMock,
    }) => {
      await page.goto("/admin/server_pools");
      await expect(page.getByTestId("server-pool-item")).toHaveCount(2);

      serverPoolsResponse.data = [];
      Object.assign(serverPoolsResponse.meta, {
        from: null,
        per_page: 1,
        to: null,
        total: 0,
      });

      const search = page.getByTestId("server-pool-search");
      await search.locator("input").fill("Test");
      const request = getServerPoolsApiMock.waitForNextRequest();
      await search.locator("button").click();
      const query = getRequestQuery(await request);

      expect(query.query).toBe("Test");
      expect(query.page).toBe("1");

      await expect(
        page.getByText("admin.server_pools.no_data_filtered"),
      ).toBeVisible();
      await expect(page.getByTestId("server-pool-item")).toHaveCount(0);
    });

    test("shows an empty list when searching for server pools with Enter", async ({
      page,
      serverPoolsResponse,
      getServerPoolsApiMock,
    }) => {
      await page.goto("/admin/server_pools");
      await expect(page.getByTestId("server-pool-item")).toHaveCount(2);

      serverPoolsResponse.data = [];
      Object.assign(serverPoolsResponse.meta, {
        from: null,
        per_page: 1,
        to: null,
        total: 0,
        total_no_filter: 0,
      });

      const input = page.getByTestId("server-pool-search").locator("input");
      await input.fill("Test2");
      const request = getServerPoolsApiMock.waitForNextRequest();
      await input.press("Enter");
      const query = getRequestQuery(await request);

      expect(query.query).toBe("Test2");
      expect(query.page).toBe("1");

      await expect(
        page.getByText("admin.server_pools.no_data", { exact: true }),
      ).toBeVisible();
      await expect(page.getByTestId("server-pool-item")).toHaveCount(0);
    });

    test.describe("with two pages", () => {
      test.beforeEach(async ({ page, getServerPoolsApiMock }) => {
        await page.goto("/admin/server_pools");
        await expect(page.getByTestId("server-pool-item")).toHaveCount(2);

        getServerPoolsApiMock.respondWithPage({
          currentPage: 1,
          lastPage: 2,
        });
        const search = page.getByTestId("server-pool-search");
        await search.locator("input").fill("T");
        const request = getServerPoolsApiMock.waitForNextRequest();
        await search.locator("button").click();
        await request;
        await expect(page.getByTestId("server-pool-item")).toHaveCount(1);
        await expect(page.getByTestId("server-pool-item")).toContainText(
          "Test",
        );
      });

      test("shows the result with pagination", async ({ page }) => {
        await expect(page.getByTestId("paginator-page")).toHaveCount(2);
        await expectActivePage(page, 0);
      });

      test("keeps the search query when changing the page", async ({
        page,
        getServerPoolsApiMock,
      }) => {
        getServerPoolsApiMock.respondWithPage({ currentPage: 2, lastPage: 2 });

        const request = getServerPoolsApiMock.waitForNextRequest();
        await page.getByTestId("paginator-next-button").nth(1).click();
        const query = getRequestQuery(await request);

        expect(query.query).toBe("T");
        expect(query.page).toBe("2");
        await expect(
          page.getByTestId("server-pool-search").locator("input"),
        ).toHaveValue("T");
        await expectActivePage(page, 1);
        await expect(page.getByTestId("server-pool-item")).toHaveCount(1);
        await expect(page.getByTestId("server-pool-item")).toContainText(
          "Production",
        );
      });

      test("resets the page when changing the search query", async ({
        page,
        getServerPoolsApiMock,
      }) => {
        getServerPoolsApiMock.respondWithPage({ currentPage: 2, lastPage: 2 });
        await page.getByTestId("paginator-next-button").nth(1).click();
        await expect(page.getByTestId("server-pool-item")).toHaveCount(1);
        await expect(page.getByTestId("server-pool-item")).toContainText(
          "Production",
        );
        await expectActivePage(page, 1);

        getServerPoolsApiMock.respondWithPage({ currentPage: 1, lastPage: 2 });
        const search = page.getByTestId("server-pool-search");
        await search.locator("input").fill("Te");
        const request = getServerPoolsApiMock.waitForNextRequest();
        await search.locator("button").click();
        const query = getRequestQuery(await request);

        expect(query.query).toBe("Te");
        expect(query.page).toBe("1");
        await expect(page.getByTestId("server-pool-item")).toHaveCount(1);
        await expect(page.getByTestId("server-pool-item")).toContainText(
          "Test",
        );
        await expectActivePage(page, 0);
      });
    });
  });

  test.describe("sort server pools", () => {
    test.beforeEach(async ({ currentUserResponse }) => {
      currentUserResponse.data.permissions = [
        "admin.view",
        "serverPools.viewAny",
        "serverPools.view",
      ];
    });

    test("shows sortable columns and uses the default sorting", async ({
      page,
      getServerPoolsApiMock,
    }) => {
      const request = getServerPoolsApiMock.waitForNextRequest();
      await page.goto("/admin/server_pools");

      expect(getRequestQuery(await request)).toMatchObject({
        page: "1",
        sort_by: "name",
        sort_direction: "asc",
      });

      const headers = page.getByTestId("server-pool-header-cell");
      await expect(headers).toHaveCount(3);
      await expect(headers.nth(0)).toHaveText("app.model_name");
      await expect(headers.nth(0)).toHaveAttribute(
        "data-p-sortable-column",
        "true",
      );
      await expect(headers.nth(0)).toHaveAttribute("data-p-sorted", "true");
      await expect(headers.nth(1)).toHaveText(
        "admin.server_pools.server_count",
      );
      await expect(headers.nth(1)).toHaveAttribute(
        "data-p-sortable-column",
        "true",
      );
      await expect(headers.nth(1)).toHaveAttribute("data-p-sorted", "false");
      await expect(headers.nth(2)).toHaveText("app.actions");
      await expect(headers.nth(2)).not.toHaveAttribute(
        "data-p-sortable-column",
        "true",
      );
    });

    test.describe("sorted by server count", () => {
      test.beforeEach(async ({ page, getServerPoolsApiMock }) => {
        await page.goto("/admin/server_pools");
        await expect(page.getByTestId("server-pool-item")).toHaveCount(2);

        getServerPoolsApiMock.respondWithPage({
          currentPage: 1,
          lastPage: 2,
        });

        const request = getServerPoolsApiMock.waitForNextResponse();
        await page.getByTestId("server-pool-header-cell").nth(1).click();
        expect(getRequestQuery(await request)).toMatchObject({
          page: "1",
          sort_by: "servers_count",
          sort_direction: "asc",
        });
        await expect(page.getByTestId("paginator-page")).toHaveCount(2);
      });

      test("shows the first page sorted by server count", async ({ page }) => {
        const headers = page.getByTestId("server-pool-header-cell");
        await expect(headers.nth(0)).toHaveAttribute("data-p-sorted", "false");
        await expect(headers.nth(1)).toHaveAttribute("data-p-sorted", "true");

        await expect(page.getByTestId("server-pool-item")).toHaveCount(1);
        await expect(page.getByTestId("server-pool-item")).toContainText(
          "Test",
        );
        await expectActivePage(page, 0);
      });

      test("keeps the sorting when changing the page", async ({
        page,
        getServerPoolsApiMock,
      }) => {
        getServerPoolsApiMock.respondWithPage({
          currentPage: 2,
          lastPage: 2,
        });
        const request = getServerPoolsApiMock.waitForNextRequest();
        await page.getByTestId("paginator-next-button").nth(1).click();

        expect(getRequestQuery(await request)).toMatchObject({
          page: "2",
          sort_by: "servers_count",
          sort_direction: "asc",
        });
        await expectActivePage(page, 1);
        await expect(
          page.getByTestId("server-pool-header-cell").nth(1),
        ).toHaveAttribute("data-p-sorted", "true");
        await expect(
          page.getByTestId("server-pool-header-cell").nth(1),
        ).toHaveAttribute("aria-sort", "ascending");
        await expect(page.getByTestId("server-pool-item")).toHaveCount(1);
        await expect(page.getByTestId("server-pool-item")).toContainText(
          "Production",
        );
      });

      test("resets pagination when changing the sort direction", async ({
        page,
        getServerPoolsApiMock,
      }) => {
        getServerPoolsApiMock.respondWithPage({
          currentPage: 2,
          lastPage: 2,
        });
        await page.getByTestId("paginator-next-button").nth(1).click();
        await expect(page.getByTestId("server-pool-item")).toHaveCount(1);
        await expect(page.getByTestId("server-pool-item")).toContainText(
          "Production",
        );
        await expectActivePage(page, 1);

        getServerPoolsApiMock.respondWithPage({
          currentPage: 1,
          lastPage: 2,
        });

        const request = getServerPoolsApiMock.waitForNextRequest();
        await page.getByTestId("server-pool-header-cell").nth(1).click();

        expect(getRequestQuery(await request)).toMatchObject({
          page: "1",
          sort_by: "servers_count",
          sort_direction: "desc",
        });
        await expectActivePage(page, 0);
        const header = page.getByTestId("server-pool-header-cell").nth(1);
        await expect(header).toHaveAttribute("data-p-sorted", "true");
        await expect(header).toHaveAttribute("aria-sort", "descending");
        await expect(page.getByTestId("server-pool-item")).toHaveCount(1);
        await expect(page.getByTestId("server-pool-item")).toContainText(
          "Test",
        );
      });

      test.describe("sorted in descending order", () => {
        test.beforeEach(async ({ page, getServerPoolsApiMock }) => {
          const response = getServerPoolsApiMock.waitForNextResponse();
          await page.getByTestId("server-pool-header-cell").nth(1).click();
          await response;
        });

        test("keeps the sorting when changing the page", async ({
          page,
          getServerPoolsApiMock,
        }) => {
          getServerPoolsApiMock.respondWithPage({
            currentPage: 2,
            lastPage: 2,
          });
          const request = getServerPoolsApiMock.waitForNextRequest();
          await page.getByTestId("paginator-next-button").nth(1).click();

          expect(getRequestQuery(await request)).toMatchObject({
            page: "2",
            sort_by: "servers_count",
            sort_direction: "desc",
          });
          await expectActivePage(page, 1);
          const header = page.getByTestId("server-pool-header-cell").nth(1);
          await expect(header).toHaveAttribute("data-p-sorted", "true");
          await expect(header).toHaveAttribute("aria-sort", "descending");
          await expect(page.getByTestId("server-pool-item")).toHaveCount(1);
          await expect(page.getByTestId("server-pool-item")).toContainText(
            "Production",
          );
        });

        test("resets the page when changing the sorted column", async ({
          page,
          getServerPoolsApiMock,
        }) => {
          getServerPoolsApiMock.respondWithPage({
            currentPage: 2,
            lastPage: 2,
          });
          await page.getByTestId("paginator-next-button").nth(1).click();
          await expectActivePage(page, 1);

          getServerPoolsApiMock.respondWithPage({
            currentPage: 1,
            lastPage: 2,
          });
          const request = getServerPoolsApiMock.waitForNextRequest();
          await page.getByTestId("server-pool-header-cell").nth(0).click();

          expect(getRequestQuery(await request)).toMatchObject({
            page: "1",
            sort_by: "name",
            sort_direction: "asc",
          });
          await expectActivePage(page, 0);
          const headers = page.getByTestId("server-pool-header-cell");
          await expect(headers.nth(1)).toHaveAttribute(
            "data-p-sorted",
            "false",
          );
          await expect(headers.nth(0)).toHaveAttribute("data-p-sorted", "true");
          await expect(headers.nth(0)).toHaveAttribute(
            "aria-sort",
            "ascending",
          );
        });
      });
    });
  });

  test.describe("button visibility", () => {
    const permissionSets = [
      {
        name: "view permission",
        permissions: ["serverPools.view"],
        add: false,
        edit: false,
        delete: false,
      },
      {
        name: "update permission",
        permissions: [
          "servers.viewAny",
          "serverPools.view",
          "serverPools.update",
        ],
        add: false,
        edit: true,
        delete: false,
      },
      {
        name: "add permission",
        permissions: [
          "servers.viewAny",
          "serverPools.view",
          "serverPools.update",
          "serverPools.create",
        ],
        add: true,
        edit: true,
        delete: false,
      },
      {
        name: "delete permission",
        permissions: [
          "servers.viewAny",
          "serverPools.view",
          "serverPools.update",
          "serverPools.create",
          "serverPools.delete",
        ],
        add: true,
        edit: true,
        delete: true,
      },
    ];

    for (const set of permissionSets) {
      test(`with ${set.name}`, async ({ page, currentUserResponse }) => {
        currentUserResponse.data.permissions.push(...set.permissions);

        await page.goto("/admin/server_pools");

        await expect(page.getByTestId("server-pool-item")).toHaveCount(2);

        if (set.add) {
          await expect(
            page.getByTestId("server-pools-add-button"),
          ).toBeVisible();
          await expect(
            page.getByTestId("server-pools-add-button"),
          ).toHaveAttribute("href", "/admin/server_pools/new");
        } else {
          await expect(page.getByTestId("server-pools-add-button")).toHaveCount(
            0,
          );
        }

        for (const id of [1, 2]) {
          const item = page.getByTestId("server-pool-item").nth(id - 1);

          await expect(
            item.getByTestId("server-pools-view-button"),
          ).toBeVisible();
          await expect(
            item.getByTestId("server-pools-view-button"),
          ).toHaveAttribute("href", `/admin/server_pools/${id}`);

          if (set.edit) {
            await expect(
              item.getByTestId("server-pools-edit-button"),
            ).toBeVisible();
            await expect(
              item.getByTestId("server-pools-edit-button"),
            ).toHaveAttribute("href", `/admin/server_pools/${id}/edit`);
          } else {
            await expect(
              item.getByTestId("server-pools-edit-button"),
            ).toHaveCount(0);
          }

          if (set.delete) {
            await expect(
              item.getByTestId("server-pools-delete-button"),
            ).toBeVisible();
          } else {
            await expect(
              item.getByTestId("server-pools-delete-button"),
            ).toHaveCount(0);
          }
        }
      });
    }
  });

  test.describe("loading state during reload", () => {
    test.beforeEach(async ({ page, currentUserResponse }) => {
      currentUserResponse.data.permissions = [
        "admin.view",
        "servers.viewAny",
        "serverPools.viewAny",
        "serverPools.view",
        "serverPools.update",
        "serverPools.create",
        "serverPools.delete",
      ];
      await page.goto("/admin/server_pools");
      await expect(page.getByTestId("server-pool-item")).toHaveCount(2);
    });

    test("buttons are disabled while reloading and enabled afterwards", async ({
      page,
      serverPoolsResponse,
      getServerPoolsApiMock,
    }) => {
      getServerPoolsApiMock.respondWith({
        json: serverPoolsResponse,
        hold: true,
      });

      // Trigger reload by triggering search
      const search = page.getByTestId("server-pool-search");
      await search.locator("button").click();

      await expect(page.getByTestId("overlay")).toBeVisible();
      await expect(search.locator("input")).toBeVisible();
      await expect(search.locator("button")).toBeVisible();
      await expect(search.locator("input")).toBeDisabled();
      await expect(search.locator("button")).toBeDisabled();
      await expect(page.getByTestId("server-pools-add-button")).toBeVisible();
      await expect(page.getByTestId("server-pools-add-button")).toBeEnabled();

      const firstItem = page.getByTestId("server-pool-item").first();
      await expect(
        firstItem.locator('button[data-test="server-pools-view-button"]'),
      ).toBeDisabled();
      await expect(
        firstItem.locator('button[data-test="server-pools-edit-button"]'),
      ).toBeDisabled();
      await expect(
        firstItem.getByTestId("server-pools-delete-button"),
      ).toBeDisabled();

      const response = getServerPoolsApiMock.waitForNextResponse();
      await getServerPoolsApiMock.release();
      await response;

      await expect(page.getByTestId("overlay")).toBeHidden();
      await expect(search.locator("input")).toBeEnabled();
      await expect(search.locator("button")).toBeEnabled();
      await expect(page.getByTestId("server-pools-add-button")).toBeEnabled();

      await expect(
        firstItem.locator('a[data-test="server-pools-view-button"]'),
      ).toHaveAttribute("href", "/admin/server_pools/1");
      await expect(
        firstItem.locator('a[data-test="server-pools-edit-button"]'),
      ).toHaveAttribute("href", "/admin/server_pools/1/edit");
      await expect(
        firstItem.getByTestId("server-pools-delete-button"),
      ).toBeEnabled();
    });
  });
});
