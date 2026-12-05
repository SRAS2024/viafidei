import { pathForItem, routeForIncoming } from "@/routes/links";

describe("incoming links", () => {
  it.each([
    ["https://etviafidei.com/prayers/hail-mary", "/prayers/hail-mary"],
    [
      "https://www.etviafidei.com/saints/saint-agnes-of-rome?utm=x#bio",
      "/saints/saint-agnes-of-rome",
    ],
    ["https://etviafidei.com/our-lady/lourdes/", "/our-lady/lourdes"],
    ["https://etviafidei.com/i/cmabc123", "/i/cmabc123"],
    ["viafidei://novenas/st-joseph", "/novenas/st-joseph"],
    ["/guides/how-to-pray-the-rosary", "/guides/how-to-pray-the-rosary"],
    ["https://etviafidei.com/saints/today", "/"],
    ["https://etviafidei.com/liturgical-calendar", "/calendar"],
    ["https://etviafidei.com/sources?letter=R", "/sources"],
    [
      "https://etviafidei.com/sources/for/cmpjatl600013128lpc9shxip",
      "/sources/for/cmpjatl600013128lpc9shxip",
    ],
    ["https://etviafidei.com/sources/for/x", "/"],
    ["https://etviafidei.com/", "/"],
  ])("%s → %s", (input, route) => {
    expect(routeForIncoming(input)).toBe(route);
  });

  it.each([
    "https://evil.example/prayers/hail-mary",
    "javascript:alert(1)",
    "https://etviafidei.com/admin/users",
    "https://etviafidei.com/api/v1/me",
    "https://etviafidei.com/prayers/../../admin",
    "https://etviafidei.com/prayers/<script>",
    "file:///etc/passwd",
  ])("%s opens Today, nothing else", (input) => {
    expect(routeForIncoming(input)).toBe("/");
  });
});

describe("item paths", () => {
  it("map every type to the website's path", () => {
    expect(pathForItem({ type: "prayer", slug: "hail-mary" })).toBe("/prayers/hail-mary");
    expect(pathForItem({ type: "apparition", slug: "fatima" })).toBe("/our-lady/fatima");
    expect(pathForItem({ type: "marian-title", slug: "star-of-the-sea" })).toBe(
      "/our-lady/star-of-the-sea",
    );
    expect(pathForItem({ type: "church-document", slug: "lumen-gentium" })).toBe(
      "/liturgy-history/lumen-gentium",
    );
    expect(pathForItem({ type: "spiritual-practice", slug: "lectio" })).toBe(
      "/spiritual-life/lectio",
    );
    expect(pathForItem({ type: "history-event", slug: "nicaea" })).toBeNull();
    // A list hands the row's title to the page, so its heading is named at once.
    expect(pathForItem({ type: "prayer", slug: "jesus-prayer", title: " The Jesus Prayer " })).toBe(
      "/prayers/jesus-prayer?title=The%20Jesus%20Prayer",
    );
    expect(pathForItem({ type: "prayer", slug: "x", title: "a".repeat(500) })).toBe(
      `/prayers/x?title=${"a".repeat(200)}`,
    );
  });
});
