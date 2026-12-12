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
      en: "46bd7055a24676e22e9c59fbd12ae57375b14bff3108d4c466f5b12767776dd6",
      es: "b2ef7785a7ceebbc5ee0bc0aaca7e18a2538279a4b54f73e76bc5fdcad7d54a3",
      fr: "73bb4fe2b60e81518cd03402ea00efba4c879b5ec6e83c46535b6655625fa7ab",
      it: "3d4b0ef582f5cb922eff0a1188732053b31c408e86c5be1aedc24b794f5f4239",
      de: "980a6f955628612e7b49c6c3e579d687d274ba341b0d0f2f6c0df5d51d1e62e6",
      pt: "bce8703717f6e1340a4a9069831e0265fd4633f14ebb1b1afccb07ac084a50fb",
      pl: "9126d0ea4e46d21093aca7e1776645bda0323278b979a04eab4fc5667acd26ed",
      la: "4342f7833eba1b92a6a57e37eab0db197e8c31baaaa248eaa634c5c62504e57e",
      tl: "e8db9e236ecb02f4eb88344846dc52692fd45be7acb77a063ae5c58270360d5c",
      vi: "431ca6bab6626e63574c3bf4b6d08921a47442fc0ca28cf796df15dfbe444d5f",
      ko: "bcc3a4ce0000778fa59f8089ed8c6fa4d79726fab647ae2069ff416d58723413",
      zh: "ad71e97853a73eb5c25905b45b468b58c383cca3cbe0a3fd878e83d7672b22ba",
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
