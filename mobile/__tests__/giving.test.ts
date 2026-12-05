/**
 * Giving pages never open inside the app (DESIGN-1.1 §6.5): the providers, the words in all
 * twelve languages, and a parish's own giving portal.
 */
import { isGiving, isGivingHost, isGivingWord, normalizePiece } from "@/parish/web/giving";
import { parseUrl } from "@/parish/web/url";

const giving = (url: string) => isGiving(parseUrl(url)!);

describe("giving providers (rule 1)", () => {
  it.each([
    "pushpay.com",
    "holyname.pushpay.com",
    "tithe.ly",
    "give.tithe.ly",
    "www.givelify.com",
    "faithdirect.net",
    "osvhub.com",
    "www.weshareonline.org",
    "www.paypal.com",
    "paypal.me",
    "venmo.com",
    "cash.app",
    "donorbox.org",
    "www.gofundme.com",
    "giving.planningcenteronline.com",
    "donate.stripe.com",
    "js.stripe.com",
    "squareup.com",
    "checkout.square.site",
    "host.nxt.blackbaud.com",
  ])("%s", (host) => {
    expect(isGivingHost(host)).toBe(true);
  });

  it.each([
    "holyname.org",
    "stripe.com",
    "planningcenteronline.com",
    "square.site",
    "givealittle.org",
  ])("%s is not one", (host) => {
    expect(isGivingHost(host)).toBe(false);
  });
});

describe("giving words (rule 2), as a whole piece or a word of it", () => {
  it.each([
    // English
    ["give"],
    ["Giving"],
    ["online-giving"],
    ["onlinegiving"],
    ["e-giving"],
    ["egiving"],
    ["donate"],
    ["Donations"],
    ["donate.html"],
    ["tithing"],
    ["offertory"],
    ["online-offering"],
    ["stewardship"],
    ["contributions"],
    ["support-us"],
    ["parish_online_giving"],
    ["Online Giving"],
    // Spanish
    ["donar"],
    ["donaci%C3%B3n"],
    ["donaciones"],
    ["diezmo"],
    ["ofrendas"],
    // French
    ["faire-un-don"],
    ["dons"],
    ["qu%C3%AAte"],
    // Italian
    ["donazione"],
    ["offerte"],
    ["dona-ora"],
    // German
    ["spenden"],
    ["Kollekte"],
    // Portuguese
    ["doa%C3%A7%C3%A3o"],
    ["doa%C3%A7%C3%B5es"],
    ["d%C3%ADzimo"],
    ["oferta"],
    // Polish
    ["darowizna"],
    ["wesprzyj"],
    ["ofiara"],
    ["taca"],
    // Vietnamese
    ["quy%C3%AAn-g%C3%B3p"],
    ["d%C3%A2ng-hi%E1%BA%BFn"],
    ["%E1%BB%A7ng-h%E1%BB%99"],
    // Tagalog
    ["abuloy"],
    ["ikapu"],
    ["handog"],
    // Korean and Chinese
    ["%ED%97%8C%EA%B8%88"],
    ["기부"],
    ["봉헌"],
    ["奉献"],
    ["奉獻"],
    ["捐款"],
    ["捐赠"],
    ["捐贈"],
  ])("%s", (piece) => {
    expect(isGivingWord(piece)).toBe(true);
  });

  it.each([
    ["mass-times"],
    ["giver"],
    ["forgiveness"],
    ["donatello"],
    ["bulletin"],
    ["about-us"],
    ["contact"],
    ["confession"],
    ["%"],
    [""],
  ])("%s is not one", (piece) => {
    expect(isGivingWord(piece)).toBe(false);
  });

  it("decodes, lowercases, strips diacritics and joins words with hyphens", () => {
    expect(normalizePiece("Doa%C3%A7%C3%A3o_Online")).toBe("doacao-online");
    expect(normalizePiece("Quy%C3%AAn+G%C3%B3p")).toBe("quyen-gop");
    expect(normalizePiece("Faire un don!")).toBe("faire-un-don");
  });
});

describe("whole addresses", () => {
  it.each([
    "https://holyname.org/give",
    "https://holyname.org/parish-life/online-giving/",
    "https://holyname.org/index.php?page=donate",
    "https://holyname.org/?utm_campaign=giving-tuesday",
    "https://holyname.org/es/donaciones",
    "https://holyname.churchcenter.com/giving",
    "https://holyname.subsplash.com/give/123",
    "https://give.holyname.org/",
    "https://donate.holyname.org/now",
    "https://www.paypal.com/donate?hosted_button_id=ABC",
  ])("%s is giving", (url) => {
    expect(giving(url)).toBe(true);
  });

  it.each([
    "https://holyname.org/",
    "https://holyname.org/mass-times",
    "https://holyname.churchcenter.com/calendar",
    "https://holyname.subsplash.com/media",
    "https://www.holyname.org/sacraments/confession",
    "https://give-thanks.org/",
  ])("%s is not", (url) => {
    expect(giving(url)).toBe(false);
  });
});
