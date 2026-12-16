import { test, expect, loginAs } from "../support/system.js";

test.describe("General", () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, "john");
    await page.goto("/rooms");
    await page.getByTestId("navbar-locale").click();
  });

  test("shows all available languages", async ({ page }) => {
    const submenu = page.getByTestId("submenu").filter({
      has: page.getByTestId("navbar-locale-de"),
    });

    await expect(submenu).toBeVisible();
    await expect(submenu.locator("li")).toHaveCount(3);
    await expect(submenu.getByTestId("navbar-locale-de")).toHaveText(
      "Deutsch (German)",
    );
    await expect(submenu.getByTestId("navbar-locale-en")).toHaveText("English");
    await expect(submenu.getByTestId("navbar-locale-fr")).toHaveText(
      "Français (French)",
    );
  });

  test("changes the selected language", async ({ page }) => {
    const submenu = page.getByTestId("submenu").filter({
      has: page.getByTestId("navbar-locale-de"),
    });

    await expect(submenu).toBeVisible();

    await submenu.getByTestId("navbar-locale-de").click();

    await expect(page.getByText("Räume").first()).toBeVisible();
  });
});
