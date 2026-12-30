import { beforeEach, describe, expect, it, vi } from "vitest";

import { prismaMock, resetPrismaMock } from "../helpers/prisma-mock";

vi.mock("@/lib/db/client", () => ({ prisma: prismaMock }));

import {
  doorsForMembers,
  doorsInWords,
  listMemberSignIns,
  pruneOldSignIns,
  recordMemberSignIn,
} from "@/lib/accounts/sign-ins";

const AT = new Date("2026-12-29T10:00:00Z");

beforeEach(() => {
  resetPrismaMock();
  prismaMock.memberSignIn.create.mockResolvedValue({ id: "s1" });
  prismaMock.user.updateMany.mockResolvedValue({ count: 1 });
});

describe("writing a sign-in down", () => {
  it("keeps the door, the device and the app's version, and marks a first app sign-in", async () => {
    await recordMemberSignIn({
      userId: "u1",
      kind: "sign-up",
      door: "ios",
      deviceLabel: " Emma's iPhone ",
      appVersion: "1.5.1",
      at: AT,
    });
    expect(prismaMock.memberSignIn.create.mock.calls[0]![0].data).toEqual({
      userId: "u1",
      at: AT,
      kind: "sign-up",
      door: "ios",
      deviceLabel: "Emma's iPhone",
      appVersion: "1.5.1",
    });
    // Only the first: a later app sign-in leaves the day as it is.
    expect(prismaMock.user.updateMany).toHaveBeenCalledWith({
      where: { id: "u1", firstAppSignInAt: null },
      data: { firstAppSignInAt: AT },
    });
  });

  it("does not take a website sign-in for an app's", async () => {
    await recordMemberSignIn({ userId: "u1", kind: "sign-in", door: "website" });
    expect(prismaMock.memberSignIn.create).toHaveBeenCalledOnce();
    expect(prismaMock.user.updateMany).not.toHaveBeenCalled();
  });

  it("never stops a sign-in, and still marks the app when the row fails", async () => {
    prismaMock.memberSignIn.create.mockRejectedValue(new Error("down"));
    await expect(
      recordMemberSignIn({ userId: "u1", kind: "sign-in", door: "android" }),
    ).resolves.toBeUndefined();
    expect(prismaMock.user.updateMany).toHaveBeenCalledOnce();
    prismaMock.memberSignIn.create.mockImplementation(() => {
      throw new Error("at once");
    });
    await expect(
      recordMemberSignIn({ userId: "u1", kind: "sign-in", door: "website" }),
    ).resolves.toBeUndefined();
  });
});

describe("a log that does not answer", () => {
  it("lets the member in after a moment, and still takes the row when it can", async () => {
    vi.useFakeTimers();
    try {
      prismaMock.memberSignIn.create.mockReturnValue(new Promise(() => undefined));
      let signedIn = false;
      const recorded = recordMemberSignIn({ userId: "u1", kind: "sign-in", door: "ios" }).then(
        () => (signedIn = true),
      );
      await vi.advanceTimersByTimeAsync(2_000);
      expect(signedIn).toBe(true);
      await recorded;
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("how long it is kept", () => {
  it("lets go of sign-ins after 400 days, and never of a sign-up", async () => {
    prismaMock.memberSignIn.deleteMany.mockResolvedValue({ count: 3 });
    // Two more of members who have not accepted the version that says so: on a real database,
    // tests/integration/member-sign-ins.test.ts.
    prismaMock.$executeRaw.mockResolvedValue(2);
    expect(await pruneOldSignIns(new Date("2027-12-31T00:00:00Z"))).toBe(5);
    expect(prismaMock.memberSignIn.deleteMany).toHaveBeenCalledWith({
      where: { kind: "sign-in", at: { lt: new Date("2026-11-26T00:00:00Z") } },
    });
  });
});

describe("reading the log", () => {
  it("says which doors each account has come through, the ones with none included", async () => {
    const later = new Date("2026-12-30T10:00:00Z");
    prismaMock.memberSignIn.groupBy.mockResolvedValue([
      { userId: "both", door: "website", kind: "sign-up", _max: { at: AT } },
      { userId: "both", door: "android", kind: "sign-in", _max: { at: later } },
      { userId: "app", door: "ios", kind: "sign-up", _max: { at: AT } },
    ]);
    const doors = await doorsForMembers(["both", "app", "none"]);
    expect(doors.get("both")).toEqual({
      website: true,
      ios: false,
      android: true,
      app: true,
      signedUpAt: "website",
      lastSignInAt: later,
      lastSignInDoor: "android",
    });
    expect([...doors.values()].map(doorsInWords)).toEqual(["Website and App", "App", "Not known"]);
    expect(doorsInWords({ website: true, app: false })).toBe("Website");
  });

  it("asks nothing for no accounts", async () => {
    expect((await doorsForMembers([])).size).toBe(0);
    expect(prismaMock.memberSignIn.groupBy).not.toHaveBeenCalled();
  });

  it("filters by either app, and by the days asked for", async () => {
    prismaMock.memberSignIn.findMany.mockResolvedValue([]);
    prismaMock.memberSignIn.count.mockResolvedValue(0);
    await listMemberSignIns({ door: "app", kind: "sign-in", from: AT }, { skip: 50, take: 25 });
    expect(prismaMock.memberSignIn.findMany.mock.calls[0]![0]).toMatchObject({
      where: { door: { in: ["ios", "android"] }, kind: "sign-in", at: { gte: AT } },
      orderBy: [{ at: "desc" }, { id: "desc" }],
      skip: 50,
      take: 25,
    });
  });
});
