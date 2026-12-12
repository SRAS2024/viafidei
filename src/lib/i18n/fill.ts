/**
 * A number Italian says with a vowel first: otto, undici, ottanta to ottantanove, ottocento
 * to ottocentonovantanove, and the same counted in thousands ("8000", "11.000").
 */
function saidWithAVowel(value: string): boolean {
  const figures = /^\d{1,3}(?:\.\d{3})+(?!\d)|^\d+/.exec(value)?.[0];
  if (!figures) return false;
  let n = Number(figures.replace(/\./g, ""));
  while (n >= 1000) n = Math.floor(n / 1000);
  return n === 8 || n === 11 || (n >= 80 && n <= 89) || (n >= 800 && n <= 899);
}

/** il → l’, al → all’, del → dell’, dal → dall’, nel → nell’, sul → sull’. */
function elided(article: string): string {
  if (article === "il") return "l’";
  if (article === "Il") return "L’";
  return `${article}l’`;
}

/** A {placeholder}, with the Italian article that stands right before it. */
const PLACES = /(?:(^|[^\p{L}])([Ii]l|[Aa]l|[Dd]el|[Dd]al|[Nn]el|[Ss]ul) )?\{(\w+)\}/gu;

/**
 * A dictionary text with its {placeholders} filled in. What a reader typed goes in as typed:
 * "$&" and "{date}" mean nothing inside a value.
 *
 * `locale` is the language of the text. Italian joins its article to a number that begins
 * with a vowel ("l’8 dicembre", "dall’858 all’867", "nell’800") where the dictionary, which
 * cannot know the number, writes "il {date}", "dal {from} al {to}", "Nel {year}".
 */
export function fill(
  text: string,
  values: Readonly<Record<string, string | number>>,
  locale?: string,
): string {
  return text.replace(
    PLACES,
    (place, before: string | undefined, article: string | undefined, key: string) => {
      if (!(key in values)) return place;
      const value = String(values[key]);
      if (!article) return value;
      return locale === "it" && saidWithAVowel(value)
        ? `${before}${elided(article)}${value}`
        : `${before}${article} ${value}`;
    },
  );
}
