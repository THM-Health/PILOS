import { expect } from "@playwright/test";

/**
 * Check a toast that contains all given texts, then close it (open toasts fail the final state check).
 * @param {import("@playwright/test").Page} page
 * @param {string|string[]} text
 */
export async function expectToastAndClose(page, text) {
  let toast = page.locator(".p-toast-message");
  for (const part of [].concat(text)) {
    toast = toast.filter({ hasText: part });
  }
  await expect(toast).toBeVisible();
  await toast.getByRole("button").click();
  await expect(toast).toBeHidden();
}

/**
 * Check that the given paginator page button is the active one.
 * @param {import("@playwright/test").Page} page
 * @param {number} index
 */
export async function expectActivePage(page, index) {
  await expect(page.getByTestId("paginator-page").nth(index)).toHaveAttribute(
    "data-p-active",
    "true",
  );
}

/**
 * Tolerance for comparing cropped and resized images: the resampling differs slightly between browser versions,
 * but a different crop or zoom is still detected.
 */
export const IMAGE_SNAPSHOT_OPTIONS = {
  threshold: 0.3,
  maxDiffPixelRatio: 0.05,
};

/**
 * Checks that the (blob url) image is loaded and looks like the screenshot.
 * The blob can't be fetched because of the CSP (connect-src).
 * @param {import("@playwright/test").Locator} image
 * @param {string} name file name of the screenshot, e.g. "profile-image.png"
 */
export async function expectImageToMatchScreenshot(image, name) {
  await expect
    .poll(() => image.evaluate((element) => element.naturalWidth))
    .toBeGreaterThan(0);
  await expect(image).toHaveScreenshot(name);
}
