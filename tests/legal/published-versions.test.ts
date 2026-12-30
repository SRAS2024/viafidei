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
      en: "055dd95fc5bbd9013c9f5caa9f3ade6522ebda4fedae91df7a0295e88670a265",
      es: "e3f8e8647c46998891389747c60a21e2f7bd7fe6f2f20bfdbda7f86a8a06d062",
      fr: "61b9b33af526eaae1e7102d3a34f4f2a48093fe162d6f64756bf8613be9586f5",
      it: "9c9276de29ef83ce69b1ab64632f8c2b348925e9a23d6221cae7d3099e5d8b99",
      de: "01f672cdeca182d590e0b89c2bd4ae5f016dd69fe8b0e9e8c4d2a5f2dd9e84ae",
      pt: "6b596b699e10f3fcb57fcce477acdd736e93abcab6f6efa70d3443b751e6ddf4",
      pl: "4943e16655dc2a3aaa0bdb6471716635566b55808762ea114e5bcde263053557",
      la: "98b20e1b0d2c5887f6b73371537326bb5f69cda92f31a439ad045b18982270c7",
      tl: "a1d9553d7fc4aabe8cd5de0e6e5d2ad67694cbde55cff1a52594cb6a1756d977",
      vi: "9098737a00db83dc0f68f7a2b379c4fd65caf48062d441ec747dfd4d2c6568f9",
      ko: "ec627794dd5c98ebaf8dfdba9479279a5d089634b3ec8de0318334414dfd4433",
      zh: "ea889a473962a991efe0cd3c9f289728e2cfe7b3ae2aaada450a95889ff8f616",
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
