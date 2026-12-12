/**
 * Spanish written by the editors (not the machine) for the sixteen sentences of the Litany of
 * Humility whose response changed on 2026-12-06 from "deliver me, O Jesus." to "deliver me,
 * Jesus." (migration 0194). Each key is one English unit exactly as the planner cuts it
 * (src/lib/translation/segments.ts). Each Spanish sentence is the one the page already showed
 * for that invocation, with its response answering as the English now does ("líbrame,
 * Jesús."). Migration 0195 stores each as a finished ContentTranslation row, so Spanish readers
 * are never shown English lines; the old sentences' rows are keyed by the old English and are
 * simply no longer asked for. Only Spanish: the other languages show the English, as they did.
 * tests/db/editor-translations-migration.test.ts keeps this file, the knowledge file and the
 * migration in step.
 */

export type SpanishOnly = Readonly<Record<string, Readonly<{ es: string }>>>;

export const EDITOR_TRANSLATIONS_2026_12_06: SpanishOnly = {
  "From the desire of being esteemed, deliver me, Jesus.": {
    es: "Del deseo de ser estimado, líbrame, Jesús.",
  },
  "From the desire of being loved, deliver me, Jesus.": {
    es: "Del deseo de ser amado, líbrame, Jesús.",
  },
  "From the desire of being extolled, deliver me, Jesus.": {
    es: "Del deseo de ser exaltado, líbrame, Jesús.",
  },
  "From the desire of being honored, deliver me, Jesus.": {
    es: "Del deseo de ser honrado, líbrame, Jesús.",
  },
  "From the desire of being praised, deliver me, Jesus.": {
    es: "Del deseo de ser alabado, líbrame, Jesús.",
  },
  "From the desire of being preferred to others, deliver me, Jesus.": {
    es: "Del deseo de ser preferido a los demás, líbrame, Jesús.",
  },
  "From the desire of being consulted, deliver me, Jesus.": {
    es: "Del deseo de ser consultado, líbrame, Jesús.",
  },
  "From the desire of being approved, deliver me, Jesus.": {
    es: "Del deseo de ser aprobado, líbrame, Jesús.",
  },
  "From the fear of being humiliated, deliver me, Jesus.": {
    es: "Del temor de ser humillado, líbrame, Jesús.",
  },
  "From the fear of being despised, deliver me, Jesus.": {
    es: "Del temor de ser despreciado, líbrame, Jesús.",
  },
  "From the fear of suffering rebukes, deliver me, Jesus.": {
    es: "Del temor de sufrir reprensiones, líbrame, Jesús.",
  },
  "From the fear of being calumniated, deliver me, Jesus.": {
    es: "Del temor de ser calumniado, líbrame, Jesús.",
  },
  "From the fear of being forgotten, deliver me, Jesus.": {
    es: "Del temor de ser olvidado, líbrame, Jesús.",
  },
  "From the fear of being ridiculed, deliver me, Jesus.": {
    es: "Del temor de ser ridiculizado, líbrame, Jesús.",
  },
  "From the fear of being wronged, deliver me, Jesus.": {
    es: "Del temor de ser agraviado, líbrame, Jesús.",
  },
  "From the fear of being suspected, deliver me, Jesus.": {
    es: "Del temor de ser sospechado, líbrame, Jesús.",
  },
};
