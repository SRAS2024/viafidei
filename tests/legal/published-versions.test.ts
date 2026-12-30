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
    version: "2026-12-30",
    material: true,
    sha256: {
      en: "5635c0542617578619e4bff8703933738a785062d8a74e89c6006ae6143c2f67",
      es: "a6b01fd4b84df4d9fbb69b7d2d242ab4fbc1cc9e57806463ef7ddf62d4f1cba4",
      fr: "c92c3964c8a8a50230ef99cfa23a6192b815e0e602b2fd339caf63b03a66abd0",
      it: "72194a35f79fd33b2c814d99024d408b5ce34c5f5084d7cedc2be2659649ec5b",
      de: "7bdbf4a94d9a85c3b52c5a00be93c7b5271438c25ab4b69dc30e1b18c1635cc3",
      pt: "427b5ee8edc06f29170c1b95aca68c0dc1e7a7c1e668a65a4d28ba11a915c88f",
      pl: "9cb0ed572a0a78cd53dcf4fcdba75d7a1a78c846419aa47d35c70942a6e4cb76",
      la: "275e3bea6ccfb71b1990425daea60aab76b4b540f94ae32520fb37da80911050",
      tl: "0abf2f0599a94924bbe6c6d348a65b9e7b8182003b6c81aaaa5d1e33082320fa",
      vi: "ca075675792c4a12b9a31b896ec5fa2b83de86aa93cf8ed0055090682643eda8",
      ko: "240930b71091c4a5741042f938a040486b84a2c7ae89d37af0d051b66d1fd530",
      zh: "f31b8d7f7862daacbbe0f688b285bb7463a6387db415077586e444eac72346d8",
    },
  },
  {
    version: "2026-12-12",
    material: true,
    sha256: {
      en: "4f075bf71d28180ecd2e199ea5d7f71e29b9848dad1211a21219fe3ef1849d1f",
      es: "0b6c82e7035476bc04d744a2999d87a517cd5bec99fad35e0dbbe2152e972c3e",
      fr: "d68e0e058713c596e94abb19f2de93097978f21f669491361d513ed6ad57cda3",
      it: "23a53ce0899d8c31149111670b9ca19dea5a89c6402c8acfed8bc618d77f5952",
      de: "ebe922e4c39c0d43999bc548e655ccc045ed644b11933e1ac54f3b0cfaf461c1",
      pt: "6b621596f91324248ceeff824ebad997b5ce1dc2298850f918a3d59f1d282a5d",
      pl: "4d893e268c0d33a817fe45e16ff050d3e4da0082f55e734a32e7a42f59477db3",
      la: "a57bd86dd9c7074fd98e21e7bc4e73d3c1f23fc15bb9dbcd0744c68b4979a4c7",
      tl: "8800292d13dcac4908d9cc800f82d31c8254ab31938b5efa68cc46ebb8b1ceef",
      vi: "aa138a37f3f606aa06ab25ed5e85da6c18b420b70c2ea9e674ebdc0bffda030a",
      ko: "b4e9263c722c0251bddaaacda9ca526e58e7085c5bacf3fe1116efec1361ecb7",
      zh: "5a646060409e5720270ac233f48e771f3541e4902b230576b0e66411eb2c9281",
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
