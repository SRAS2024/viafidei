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

/**
 * The Italian articles, alone and joined to their preposition, before such a number: "l’8
 * dicembre", "dall’858", "tutti gli 8".
 */
const BEFORE_A_VOWEL: Readonly<Record<string, string>> = {
  il: "l’",
  al: "all’",
  del: "dell’",
  dal: "dall’",
  nel: "nell’",
  sul: "sull’",
  la: "l’",
  alla: "all’",
  della: "dell’",
  dalla: "dall’",
  nella: "nell’",
  sulla: "sull’",
  i: "gli ",
  ai: "agli ",
  dei: "degli ",
  dai: "dagli ",
  nei: "negli ",
  sui: "sugli ",
};

/** The article in the form such a number asks for, with the capital it was written with. */
function beforeAVowel(article: string): string {
  const form = BEFORE_A_VOWEL[article.toLowerCase()]!;
  const capital = article.charAt(0) !== article.charAt(0).toLowerCase();
  return capital ? form.charAt(0).toUpperCase() + form.slice(1) : form;
}

/** A {placeholder}, with the Italian article that stands right before it. */
const PLACES = new RegExp(
  `(?:(^|[^\\p{L}])(${Object.keys(BEFORE_A_VOWEL).join("|")}) )?\\{(\\w+)\\}`,
  "giu",
);

/**
 * A dictionary text with its {placeholders} filled in. What a reader typed goes in as typed:
 * "$&" and "{date}" mean nothing inside a value.
 *
 * `locale` is the language of the text. Italian joins its article to a number that begins
 * with a vowel ("l’8 dicembre", "dall’858 all’867", "tutti gli 8 eventi") where the dictionary,
 * which cannot know the number, writes "il {date}", "dal {from} al {to}", "i {count}".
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
        ? `${before}${beforeAVowel(article)}${value}`
        : `${before}${article} ${value}`;
    },
  );
}
