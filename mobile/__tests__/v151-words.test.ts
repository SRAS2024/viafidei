import { spokenHeading } from "@/a11y/words";
import { translate, translatorFor } from "@/i18n";
import { fillIn } from "@/i18n/names";
import { entryInCurrentWords } from "@/inbox/bodyNow";
import type { InboxEntry } from "@/inbox/store";

const entry = (kind: InboxEntry["kind"], body?: string): InboxEntry => ({
  id: "a",
  kind,
  title: "Via Fidei",
  ...(body ? { body } : null),
  url: "/x",
  firedAt: "2026-12-20T10:00:00.000Z",
});

describe("1.5.1 words", () => {
  it("a heading's closing stop is left off on Android only", () => {
    expect(spokenHeading("A quiet place to pray, and to return.", "android")).toBe(
      "A quiet place to pray, and to return",
    );
    expect(spokenHeading("기도하는 곳。", "android")).toBe("기도하는 곳");
    expect(spokenHeading("A quiet place to return.", "ios")).toBe("A quiet place to return.");
    expect(spokenHeading("No stop", "android")).toBe("No stop");
  });

  it("Korean: a name whose particle is unknown is never shown with both forms", () => {
    const ko = (key: Parameters<typeof translate>[1], title: string) =>
      translate("ko", key, { title, name: title });
    for (const key of [
      "item.favorited",
      "downloads.removed",
      "favorites.removeNamed",
      "saved.removeNamed",
      "savedReadings.added",
      "journals.deleteTitle",
      "sacraments.said.added",
    ] as const) {
      expect(ko(key, "Regina Caeli")).not.toMatch(/\([가-힣으]+\)/u);
      expect(ko(key, "Regina Caeli")).toContain("Regina Caeli");
    }
    expect(fillIn("ko", "{title}을(를) 삭제", { title: "주님의 기도" })).toBe("주님의 기도를 삭제");
  });

  it("German: a title with its own comma is quoted", () => {
    expect(
      translate("de", "saved.removeReminderNamed", { title: "Gegrüßet seist du, Maria" }),
    ).toBe("Diese Erinnerung für „Gegrüßet seist du, Maria“ entfernen");
    expect(translate("de", "downloads.removed", { title: "Ave, Maria" })).toBe(
      "„Ave, Maria“ wurde von diesem Gerät entfernt.",
    );
  });

  it("the bell row says the reminder in the app's current language", () => {
    const de = translatorFor("de");
    const la = translatorFor("la");
    const en = (k: Parameters<typeof translate>[1]) => translate("en", k);
    expect(entryInCurrentWords(entry("prayer", en("reminders.body.prayer")), de).body).toBe(
      translate("de", "reminders.body.prayer"),
    );
    expect(entryInCurrentWords(entry("rosary", en("reminders.body.rosary")), la).body).toBe(
      translate("la", "reminders.body.rosary"),
    );
    // Stored in German, app now in English.
    expect(
      entryInCurrentWords(
        entry("hour", translate("de", "reminders.body.hour")),
        translatorFor("en"),
      ).body,
    ).toBe(en("reminders.body.hour"));
    // Not one of its own words (several in one notice, the readings' day): kept.
    expect(entryInCurrentWords(entry("general", "Rosary, Angelus"), de).body).toBe(
      "Rosary, Angelus",
    );
    expect(entryInCurrentWords(entry("readings", "Third Sunday of Advent"), de).body).toBe(
      "Third Sunday of Advent",
    );
    expect(entryInCurrentWords(entry("prayer"), de).body).toBeUndefined();
  });
});
