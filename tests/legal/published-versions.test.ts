/**
 * Every version of the Agreement, by the SHA-256 of its text in each language: what its
 * stored rows hold, what its page shows for ever and what its acceptances name
 * (docs/legal/implementation.md §2).
 *
 * The current version is listed too. Once a server has started with a version, its words
 * are stored and can never change: with other words under the same version in any language,
 * every acceptance is refused, and no one can sign up. So this file fails when a text
 * changes. Before its version is out, put the new hash here; after that, publish a new
 * version instead and leave these lines as they are.
 */
import { describe, expect, it } from "vitest";

import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";
import {
  AGREEMENT_EARLIER_VERSIONS,
  AGREEMENT_EFFECTIVE_DATE,
  AGREEMENT_MATERIAL,
  AGREEMENT_TEXT_LOCALES,
  AGREEMENT_VERSION,
  agreementTextFor,
} from "@/lib/legal/agreement";

interface PublishedVersion {
  version: string;
  /** Whether it asked everyone to accept again; fixed when it went out. */
  material: boolean;
  sha256: Record<Locale, string>;
}

/** Newest first. */
const VERSIONS: readonly PublishedVersion[] = [
  {
    version: "2026-12-12",
    material: true,
    sha256: {
      en: "87e4d13e5775007c377ea4e99df74eb2f04e24ec31941dbfdddeec31093331f1",
      es: "3661ea290f71263b6dcfee7c21a49eb14f7d39c34eabee47a47a686f8197657d",
      fr: "54020de2448d732a66ead40d6b27235489aaf9046ca48bce3c4313a8613a86e7",
      it: "8c6c4668eb129b1cedbdf9a9a5e96c5d20e9c7ebef7d7a6da6265726797fe3aa",
      de: "6007a4d0fadb4c720274c0f763726f4e81390b4289b779cd7109607fa38b3f23",
      pt: "8dd626f5299e3790dce6075bc37d2e6d6cbbebd8d074d3e8256856027d07c3af",
      pl: "fea1694c79e41874961ef3fac9611fd68e4aa503011f673ec5bf3ffa7ad08f21",
      la: "e6427fc653ddbcb06852fdc61fc1b480b0f20c5bc4db55db2ec3ce4b0b5a3550",
      tl: "64168cf5ad519ce1b926a4aa9eb23878c8c4568318991faf5aef593ca23bafd8",
      vi: "61f9d0031cc236890c2002c58b7bac11014e50b4cd9e465d5eab75b53d750b91",
      ko: "56cafc5ad73ed458f781aac1c9e860e2308b9e85d5929b9e168e4cf5520b9ffc",
      zh: "e32447300247669141d78cb96c64ec290dcfc0c791610330ea94341400d8b3bd",
    },
  },
  {
    version: "2026-12-06",
    material: false,
    sha256: {
      en: "073a678bf037b1e3a27b85aa58d9cd51a8c3c2815c3ed5c5a5fdd647e46a103d",
      es: "df3faf02266457206a02fa894f518bd1d62dafb7eed76fc28a6723271f249049",
      fr: "99d16b3e486fc591efe965873aaaa1959fa9d7abfcb764ca539e5570b59c00a9",
      it: "0f3030a324a281d33f8551f289a9dfd588a7116ecce2edb3659a11c586ad3632",
      de: "3afa144adcd382654bda2f5f1a9ab4e566aacf2182b0439cf514874f43d41c43",
      pt: "f72587c648bfee4070834932c16b48bc220ece086828c420bfcb31f5540c6e47",
      pl: "b758926693b6c8fd914e4fb995c19e50140ff0a41ae02076500270d379ad350f",
      la: "97bca671156923610b323dbdd6ae2d8edfafc225f6398aa49727fb3d0324d699",
      tl: "351d71bac55b62158e9688279c5b0178269a57eb3ae44f0cf16497366413ff18",
      vi: "bd1e36dfbb1f8a7b9083cd3d6a7df3ed1c07a4d7152c6875fea400ac9dd51efe",
      ko: "bf152e0567dcdd7442ff9fe46516766269c26421c3ee5968cf9958fc446abc37",
      zh: "46dd35a46d8de59c1abf63dc6fc9cbc7994fbe600d74c5b6b242c5164e250786",
    },
  },
  {
    version: "2026-12-04",
    material: true,
    sha256: {
      en: "547f33541765649c7ba22719326bb2238bb1203b450d47cafddd1c6942bb279d",
      es: "eea5647ba9929419d0cb1cb830737fe43445c201e841fe240836386b8e4af6f3",
      fr: "4365407c18874a732dcdb37c2617482ba1a58409480360cd8cc246f380b4a712",
      it: "2ff962d9983745a1db244fb0e6828fc3dd6b80fcda3a1634ca17a59daf0f4006",
      de: "aaadb00893bcaf6cb3674ee22a94f26983699dcb29a4e3cd504c8a34e4623e30",
      pt: "ada1f010b209094b0f1cf0ccfdfc09db26e9aee57215f533a9345b0668932520",
      pl: "0783ffe97d9082bf1cce3a1540a49d3baf67a495eea58f874c46023c834f0550",
      la: "f4daa89871a6b475072ed95a12bc0d767f447d501f852991777eabe3c897a8e0",
      tl: "8730a2a940a0130b316fb4fc98ad42a669ee378917cf671ee3df9eb1c6087995",
      vi: "df283f062fc63f23e3af288dac83d87361ad290f4686d74554730b653a26ba5f",
      ko: "bb5b48eaf169e77bd15dcb0d88403574fe9eaf438bd6ef43252fe17c37cbf164",
      zh: "305e67edd1dbe040e5959ba1c07884f36b27cfa0428d38117cda4d97dffe25bc",
    },
  },
];

const [current, ...earlier] = VERSIONS;

describe("the Agreement's published versions", () => {
  it("has the current version's words exactly as listed here, in every language", () => {
    expect(AGREEMENT_VERSION).toBe(current!.version);
    expect(AGREEMENT_EFFECTIVE_DATE).toBe(current!.version);
    expect(AGREEMENT_MATERIAL).toBe(current!.material);
    expect([...AGREEMENT_TEXT_LOCALES].sort()).toEqual([...SUPPORTED_LOCALES].sort());
    const served = Object.fromEntries(
      SUPPORTED_LOCALES.map((locale) => [locale, agreementTextFor(locale)!.sha256]),
    );
    expect(served).toEqual(current!.sha256);
  });

  it("knows every earlier version, newest first, as material or not as it went out", () => {
    expect(AGREEMENT_EARLIER_VERSIONS).toEqual(
      earlier.map(({ version, material }) => ({ version, material })),
    );
  });

  it("never gives two versions, or two languages of one, the same words", () => {
    const hashes = VERSIONS.flatMap((one) => Object.values(one.sha256));
    expect(hashes).toHaveLength(VERSIONS.length * SUPPORTED_LOCALES.length);
    expect(new Set(hashes).size).toBe(hashes.length);
    for (const hash of hashes) expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });
});
