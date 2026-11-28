/**
 * Saint records whose biography the editors wrote from the Church's and the saint's own
 * congregation's pages, in place of a text taken from Wikipedia. Migration 0190 stores
 * each; this file is the record of what was written and from which pages, and a test
 * keeps the two equal. The worker never rewrites a published biography, and the stage
 * these records rest on is held by STAGE_CORRECTIONS (saint-facts.ts).
 *
 * `provenance.biography` is "original": no Wikipedia text remains, so no Wikipedia
 * credit is owed (wikipedia-attribution.ts names a source only for "wikipedia").
 */

export interface HandWrittenSaint {
  slug: string;
  title: string;
  canonicalName: string;
  subtitle: string;
  biography: string;
  /** The pages every fact of the biography was read from. */
  citations: readonly string[];
}

export const BLESSED_FRANCISZKA_SIEDLISKA: HandWrittenSaint = {
  slug: "saint-franciszka-siedliska",
  title: "Blessed Franciszka Siedliska",
  canonicalName: "Franciszka Siedliska",
  subtitle: "Blessed · Religious founder · Feast November 21",
  biography:
    'Franciszka Siedliska was born on 12 November 1842 at Roszkowa Wola, near Warsaw, into a wealthy Polish noble family. In 1873 she travelled to Rome to ask the blessing of Pope Pius IX, and there, in 1875, she founded the Congregation of the Sisters of the Holy Family of Nazareth; her name in religion is Mary of Jesus the Good Shepherd. She gave her sisters the hidden life of the Holy Family at Nazareth as their model and "Thy will be done" as their motto, and sent them to serve families, children without religious upbringing, the poor, the sick and the elderly. In 1885 she and a group of her sisters went to Chicago to serve Polish immigrant children and families. She died in Rome on 21 November 1902, the feast of the Presentation of Mary. Pope John Paul II beatified her in Rome on 23 April 1989.',
  citations: [
    // The beatification, 23 April 1989, and her name in religion (homily of that day).
    "https://www.vatican.va/content/john-paul-ii/it/homilies/1989/documents/hf_jp-ii_hom_19890423_cinque-beati.html",
    // The Holy See's list of John Paul II's beatifications: "Maria of Jesus Siedliska (Apr. 23)", 1989.
    "https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_list_blesseds-jp-ii_en.html",
    // John Paul II to the Polish pilgrims, 24 April 1989: the Holy Family of Nazareth as her
    // sisters' model, and those they were to serve.
    "https://www.vatican.va/content/john-paul-ii/pl/speeches/1989/april/documents/hf_jp-ii_spe_19890424_pellegrini-siedliska.html",
    // Her congregation: Rome 1873 (Pius IX), the foundation in Rome in 1875, beatified 23 April 1989.
    "https://www.nazarethfamily.org/?page_id=1164",
    // Her congregation: born 12 November 1842 at Roszkowa Wola near Warsaw.
    "https://nazarethfamily.org/?p=9803",
    // Her congregation (US province): to Chicago in 1885 with a group of sisters. The number is
    // left out: this page says 11 and Holy Family University (below) says ten.
    "https://nazarethcsfn.org/about-us/history",
    // Holy Family University (sponsored by her congregation): died in Rome on 21 November
    // 1902, the feast of the Presentation; the motto "Thy will be done".
    "https://www.holyfamily.edu/about/news-and-media/news/remembering-foundress-sisters-holy-family-nazareth-frances-siedliska-blessed-mary-jesus-good",
  ],
};

export const HAND_WRITTEN_SAINTS: readonly HandWrittenSaint[] = [BLESSED_FRANCISZKA_SIEDLISKA];
