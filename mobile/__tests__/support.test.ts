import { supportOutcome } from "../app/(tabs)/(today,prayers,calendar,parish,profile)/support";

jest.mock("@/api", () => ({
  apiBase: async () => "https://etviafidei.com/api/v1",
  getSession: () => ({}),
}));

describe("support answers", () => {
  it.each([
    [201, { ok: true, outcome: "filed", number: 12 }, { kind: "filed", number: 12 }],
    [202, { ok: true, outcome: "queued" }, { kind: "queued" }],
    [
      400,
      { ok: false, outcome: "invalid", field: "email" },
      { kind: "error", key: "site:support.error.email", field: "email" },
    ],
    [429, { ok: false, outcome: "busy" }, { kind: "error", key: "site:support.error.busy" }],
    [429, { ok: false, outcome: "rate" }, { kind: "error", key: "site:support.error.rate" }],
    [503, null, { kind: "error", key: "site:support.error.server" }],
  ])("%i", (status, body, out) => expect(supportOutcome(status, body as never)).toEqual(out));
});
