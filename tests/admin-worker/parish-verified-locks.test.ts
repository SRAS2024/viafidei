/**
 * A parish field confirmed against an official source (payload.verifiedFields) is never
 * changed or dropped by a worker lane; only the verification writer may change it.
 */
import { describe, expect, it } from "vitest";

import {
  isVerifiedParish,
  lockedPayloadKeys,
  withVerifiedParishFields,
  withoutVerifiedParishChanges,
} from "@/lib/admin-worker/parish-verified";

const current = {
  address: "742 Arlington Road N.",
  postalCode: "32211",
  city: "Jacksonville",
  latitude: 30.33,
  longitude: -81.6,
  phone: "(904) 555-0100",
  verifiedFields: ["address", "postalCode", "location"],
};

describe("verified-field locks from the stored row", () => {
  it("treats any row with confirmed fields as verified", () => {
    expect(isVerifiedParish("christ-the-king-jacksonville", current)).toBe(true);
    expect(isVerifiedParish("christ-the-king-jacksonville", { address: "x" })).toBe(false);
  });

  it("puts confirmed values (and the town, and the list) back over a lane's proposal", () => {
    const proposed = withVerifiedParishFields(
      "christ-the-king-jacksonville",
      {
        address: "North Arlington Road",
        postalCode: "32099",
        city: "Arlington",
        phone: "1",
        latitude: 1,
      },
      current,
    );
    expect(proposed).toEqual({
      address: "742 Arlington Road N.",
      postalCode: "32211",
      city: "Jacksonville",
      phone: "1",
      latitude: 30.33,
      longitude: -81.6,
      verifiedFields: ["address", "postalCode", "location"],
    });
  });

  it("lets only the verification writer change them", () => {
    const proposed = { address: "742 Arlington Rd N" };
    expect(withVerifiedParishFields("x", proposed, current, { verification: true })).toBe(proposed);
  });

  it("drops a lane's change to a locked key and keeps the rest", () => {
    expect(
      withoutVerifiedParishChanges("x", { postalCode: "1", phone: "2", massTimes: "3" }, current),
    ).toEqual({ phone: "2", massTimes: "3" });
  });

  it("locks the coordinate pair for 'location' and the town for an address", () => {
    expect([...lockedPayloadKeys(["location"])].sort()).toEqual(
      ["latitude", "longitude", "verifiedFields"].sort(),
    );
    expect(lockedPayloadKeys(["address"]).has("countryCode")).toBe(true);
    expect(lockedPayloadKeys([]).size).toBe(0);
  });
});
