import { expect } from "./test.js";
import { expectToastAndClose } from "./assertions.js";
import { mockApiRequest } from "./api.js";

/**
 * Check that a user who was never logged in is redirected to the login page (without a toast) when visiting the page.
 * Use this helper to test visiting a page without an authenticated user. For a redirect caused by a 401 response,
 * use expectLoginRedirect instead.
 * @param {import("@playwright/test").Page} page
 * @param {string} path
 */
export async function testVisitAsUnauthenticated(page, path) {
  // Overrides the mock of the logged in user, also for tests that use `authenticated: true`
  await mockApiRequest(page, "GET", "currentUser", { json: {} });

  await page.goto(path);
  await expect(page).toHaveURL((url) =>
    url.href.includes("/login?redirect=" + path),
  );
}

/**
 * Check that the user was redirected to the login page with the unauthenticated toast.
 * @param {import("@playwright/test").Page} page
 * @param {string} path - path that was redirected from (without leading origin)
 */
export async function expectLoginRedirect(page, path) {
  await expect(page).toHaveURL((url) =>
    url.href.includes("/login?redirect=" + path),
  );
  await expectToastAndClose(page, "app.flash.unauthenticated");
}
