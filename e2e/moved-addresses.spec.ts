import { expect, test } from "@playwright/test";

// Links keep working when content moves (owner's item 24), on the real server: an old
// address answers with a redirect before anything streams, never a 200 that refreshes
// itself a second later, and a link that is nearly right still arrives.

test("the old Liturgy & History index and its timeline lead to /history, permanently", async ({
  request,
}) => {
  for (const path of ["/liturgy-history", "/liturgy-history/timeline"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(308);
    expect(new URL(response.headers()["location"]!, "http://x").pathname, path).toBe("/history");
  }
});

test("a member's old saved-prayers page leads to the saved content, filtered", async ({
  request,
}) => {
  const response = await request.get("/profile/prayers", { maxRedirects: 0 });
  expect(response.status()).toBe(308);
  expect(response.headers()["location"]).toContain("/profile/favorites?type=PRAYER");
});

test("a prayer's address typed in capitals, or with a full stop after it, still arrives", async ({
  page,
  request,
}) => {
  const live = await request.get("/prayers/our-father", { maxRedirects: 0 });
  test.skip(live.status() !== 200, "The Our Father is not published in this database.");
  for (const path of ["/prayers/Our-Father", "/prayers/our-father."]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(308);
    expect(new URL(response.headers()["location"]!, "http://x").pathname, path).toBe(
      "/prayers/our-father",
    );
  }
  await page.goto("/prayers/Our-Father");
  await expect(page).toHaveURL(/\/prayers\/our-father$/);
});

test("an address nothing means is still a 404, whatever its case", async ({ request }) => {
  expect((await request.get("/prayers/No-Such-Entry.", { maxRedirects: 0 })).status()).toBe(404);
});
