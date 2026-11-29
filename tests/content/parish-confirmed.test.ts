/**
 * Owner item 10: a parish detail reaches a reader only when confirmed against an official
 * source (payload.verifiedFields); the town, name and designation always show.
 */
import { describe, expect, it } from "vitest";

import {
  confirmedParishFields,
  mapsSearchUrls,
  parishFromOpenStreetMap,
  parishMapsSearchQuery,
  publicParishDetails,
} from "@/lib/content-shared/parish-confirmed";
import { publicSavedPayload } from "@/lib/data/saved";

const stored = {
  address: "Oregan Lane",
  postalCode: "33216",
  city: "Jacksonville",
  state: "Florida",
  country: "United States",
  countryCode: "US",
  latitude: 30.28,
  longitude: -81.54,
  phone: "(904) 555-0100",
  website: "https://example.org",
  massTimes: "Sunday 9:00",
  sourceRef: "osm:node/1",
  citations: ["https://www.openstreetmap.org/node/1"],
  _meta: { addressResearch: { sources: ["osm", "nominatim"] } },
};

describe("publicParishDetails", () => {
  it("withholds every unconfirmed detail and keeps the town", () => {
    expect(publicParishDetails(stored)).toEqual({
      city: "Jacksonville",
      state: "Florida",
      country: "United States",
      countryCode: "US",
      address: null,
      postalCode: null,
      latitude: null,
      longitude: null,
      phone: null,
      email: null,
      website: null,
      diocese: null,
      addressConfirmed: false,
    });
  });

  it("shows exactly the confirmed fields", () => {
    const shown = publicParishDetails({ ...stored, verifiedFields: ["address", "phone"] });
    expect(shown).toMatchObject({
      address: "Oregan Lane",
      phone: "(904) 555-0100",
      postalCode: null,
      website: null,
      latitude: null,
      addressConfirmed: true,
    });
    expect(publicParishDetails({ ...stored, verifiedFields: ["location"] })).toMatchObject({
      latitude: 30.28,
      longitude: -81.54,
      address: null,
    });
  });

  it("ignores anything but a list of names", () => {
    expect(confirmedParishFields({ verifiedFields: "address" }).size).toBe(0);
    expect([...confirmedParishFields({ verifiedFields: ["address", 3] })]).toEqual(["address"]);
  });
});

describe("the Maps search an unconfirmed listing offers", () => {
  it("looks for the name and town, never a guessed street", () => {
    const q = parishMapsSearchQuery("Blessed Trinity", { city: "Jacksonville", state: "Florida" });
    expect(q).toBe("Blessed Trinity, Jacksonville, Florida");
    expect(mapsSearchUrls(q)).toEqual({
      appleMapsUrl: "https://maps.apple.com/?q=Blessed%20Trinity%2C%20Jacksonville%2C%20Florida",
      googleMapsUrl:
        "https://www.google.com/maps/search/?api=1&query=Blessed%20Trinity%2C%20Jacksonville%2C%20Florida",
    });
  });

  it("credits OpenStreetMap for its records", () => {
    expect(parishFromOpenStreetMap(stored)).toBe(true);
    expect(parishFromOpenStreetMap({ citations: ["https://dosafl.com/"] })).toBe(false);
  });
});

describe("publicSavedPayload (GET /api/saved/<segment>)", () => {
  it("never sends provenance or an unconfirmed parish detail", () => {
    const out = publicSavedPayload("PARISH", stored) as Record<string, unknown>;
    expect(out).not.toHaveProperty("_meta");
    for (const key of [
      "address",
      "postalCode",
      "latitude",
      "phone",
      "website",
      "massTimes",
      "sourceRef",
      "citations",
    ]) {
      expect(out).not.toHaveProperty(key);
    }
    expect(out).toMatchObject({ city: "Jacksonville", country: "United States" });
  });

  it("keeps a confirmed one, and strips only _meta from other types", () => {
    const out = publicSavedPayload("PARISH", {
      ...stored,
      verifiedFields: ["address", "massTimes"],
    }) as Record<string, unknown>;
    expect(out).toMatchObject({ address: "Oregan Lane", massTimes: "Sunday 9:00" });
    expect(publicSavedPayload("PRAYER", { body: "x", _meta: { a: 1 } })).toEqual({ body: "x" });
  });
});
