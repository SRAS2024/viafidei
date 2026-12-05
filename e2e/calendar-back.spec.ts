import { expect, test } from "@playwright/test";

// Back to the calendar comes back to the Church and country the visitor chose there, not
// to those of the page's first render: Next's router can restore the page from its cache
// with its first props, so the calendar takes the address's choice once mounted.

test.use({ timezoneId: "America/New_York" });

test("Back keeps the chosen country and Church", async ({ page }) => {
  test.setTimeout(45_000);
  await page.goto("/liturgical-calendar");
  const country = page.getByLabel("Country", { exact: true });
  const church = page.getByLabel("Church", { exact: true });
  await expect(country).toBeVisible({ timeout: 15_000 });

  await country.selectOption("PH");
  await expect(page).toHaveURL(/country=PH/);
  await church.selectOption("ukrainian");
  await expect(page).toHaveURL(/church=ukrainian/);
  await church.selectOption("roman");
  await expect(page).toHaveURL(/church=roman/);

  await page.getByRole("link", { name: /Open these readings on their own page/ }).click();
  await expect(page).toHaveURL(/\/liturgy\/readings/);
  await page.goBack();

  await expect(page).toHaveURL(/country=PH/);
  await expect(country).toHaveValue("PH");
  await expect(church).toHaveValue("roman");
  // The Philippines' own calendar (since 2026-12-05; before, the General Roman Calendar),
  // not the United States' of the page's first render.
  await expect(page.locator(".vf-calendar-result")).toContainText("the Philippines");
});
