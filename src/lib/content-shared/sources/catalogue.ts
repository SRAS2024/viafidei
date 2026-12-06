/**
 * The catalogue of sources Via Fidei's pages draw on: every book, Church document
 * collection, website and dataset, with its edition details and licence. It is the
 * record the public Sources page (/sources) lists and each item's own sources page
 * (/sources/for/<id>) points into. Pure data: no I/O.
 *
 * A source is a work as a bibliographer cites it: a book edition (the scan actually
 * read is named), a website or a section of one that is a collection (the Catholic
 * Encyclopedia on New Advent), or a dataset. Single pages of a website are not sources
 * of their own; they are the "pages used" shown on an item's sources page.
 *
 * Edition details of the scanned books are the Internet Archive's own catalogue record
 * of the copy read (read 2026-11-28), not guesses. Wikipedia is listed only while some
 * text still owes it credit (CC BY-SA 4.0); it is being replaced by original writing.
 */

export type SourceLicence =
  | "public-domain"
  | "cc0"
  | "cc-by-sa-4"
  | "odbl"
  | "copyright-quoted"
  | "copyright-linked"
  | "facts";

export const LICENCE_URLS: Partial<Record<SourceLicence, string>> = {
  cc0: "https://creativecommons.org/publicdomain/zero/1.0/",
  "cc-by-sa-4": "https://creativecommons.org/licenses/by-sa/4.0/",
  odbl: "https://opendatacommons.org/licenses/odbl/1-0/",
};

export interface Source {
  /** Stable key, used in links (/sources#src-<key>) and by the app API. */
  key: string;
  title: string;
  /** BCP-47 language of the title when it is not English (VoiceOver reads it right). */
  titleLang?: string;
  /** Author, editor, translator or issuing body, as the title page names them. */
  author?: string;
  edition?: string;
  publisher?: string;
  year?: string;
  /** Where the source can be read (the scan, the collection's home page, the site). */
  url: string;
  licence: SourceLicence;
  /** The exact words a licence or a provider asks to be shown. */
  credit?: string;
  /** One plain sentence on what the source is used for or how it was handled. */
  note?: string;
  /**
   * URL prefixes (without scheme or "www.") that belong to this source. The longest
   * matching prefix wins, so a collection beats the website it is on.
   */
  match: readonly string[];
}

const PD_SCAN = "public-domain" as const;
const ARCHIVE = "Internet Archive scan of the printed book";

/** Scanned books read for prayer, novena and hymn texts (all printed before 1929). */
const BOOKS: Source[] = [
  {
    key: "raccolta-1910",
    title: "The Raccolta, or Collection of Indulgenced Prayers and Good Works",
    author: "Sacred Penitentiary Apostolic",
    publisher: "Burns & Oates (London); Benziger Brothers (New York)",
    year: "1910",
    url: "https://archive.org/details/theraccoltaorcol00unknuoft",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/theraccoltaorcol00unknuoft"],
  },
  {
    key: "raccolta-1857",
    title: "The Raccolta, or Collection of Indulgenced Prayers",
    author: "Compiled by T. Galli; translated by Ambrose St. John",
    year: "1857",
    url: "https://archive.org/details/raccoltaorcolle00raccgoog",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/raccoltaorcolle00raccgoog"],
  },
  {
    key: "britt-hymns-1922",
    title: "The Hymns of the Breviary and Missal",
    author: "Matthew Britt, O.S.B. (editor)",
    publisher: "Burns Oates & Washbourne (London)",
    year: "1922",
    url: "https://archive.org/details/hymnsofbreviarym00britrich",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/hymnsofbreviarym00britrich"],
  },
  {
    key: "manual-of-prayers-1889",
    title: "A Manual of Prayers for the Use of the Catholic Laity",
    author:
      "Prepared by order of the Third Plenary Council of Baltimore; Clarence E. Woodman (editor)",
    publisher: "Catholic Publication Society Co. (New York)",
    year: "1889",
    url: "https://archive.org/details/manualofprayersf00wood",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/manualofprayersf00wood"],
  },
  {
    key: "preces-gertrudianae-1861",
    title:
      "Preces Gertrudianae: Prayers of St. Gertrude and St. Mechtilde of the Order of St. Benedict",
    author: "Thomas Alder Pope (translator)",
    year: "1861",
    url: "https://archive.org/details/PrecesGertrudianae",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/PrecesGertrudianae"],
  },
  {
    key: "newman-meditations-1893",
    title: "Meditations and Devotions of the Late Cardinal Newman",
    author: "John Henry Newman; William Paine Neville (editor)",
    publisher: "Longmans, Green (London and New York)",
    year: "1893",
    url: "https://archive.org/details/a600404300newmuoft",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/a600404300newmuoft"],
  },
  {
    key: "newman-verses-1889",
    title: "Verses on Various Occasions",
    author: "John Henry Newman",
    publisher: "Longmans, Green (London and New York)",
    year: "1889",
    url: "https://archive.org/details/a676839800newmuoft",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/a676839800newmuoft"],
  },
  {
    key: "newman-sermons-1891",
    title: "Sermons Bearing on Subjects of the Day",
    author: "John Henry Newman; William John Copeland (editor)",
    publisher: "Longmans, Green (London and New York)",
    year: "1891",
    url: "https://archive.org/details/a600668900newmuoft",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/a600668900newmuoft"],
  },
  {
    key: "little-office-1915",
    title:
      "The Little Office of the Blessed Virgin Mary, and the Office of the Dead, in Latin and English",
    publisher: "Benziger Brothers (New York)",
    year: "1915",
    url: "https://archive.org/details/littleofficeofbl00newy",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/littleofficeofbl00newy"],
  },
  {
    key: "office-holy-week-1875",
    title:
      "The Complete Office of Holy Week, according to the Roman Missal and Breviary, in Latin and English",
    publisher: "Benziger (New York)",
    year: "1875",
    url: "https://archive.org/details/completeofficeh00churgoog",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/completeofficeh00churgoog"],
  },
  {
    key: "lings-novenas-1897",
    title: "Our Favorite Novenas",
    author: "A. A. Lings",
    publisher: "Benziger Brothers",
    year: "1897",
    url: "https://archive.org/details/ourfavoritenoven0000revd",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/ourfavoritenoven0000revd"],
  },
  {
    key: "revelations-st-bridget-1852",
    title:
      "Revelations of St. Bridget on the Life and Passion of Our Lord and the Life of His Blessed Mother",
    author: "William H. Neligan (editor)",
    year: "1852",
    url: "https://archive.org/details/revelationsofstb0000revw",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/revelationsofstb0000revw"],
  },
  {
    key: "hammer-holy-helpers-1909",
    title: "Mary, Help of Christians, and the Fourteen Saints Invoked as Holy Helpers",
    author: "Bonaventure Hammer, O.F.M. (compiler)",
    publisher: "Benziger Brothers (New York and Cincinnati)",
    year: "1909",
    url: "https://archive.org/details/maryhelpofchrist0000hamm",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: [
      "archive.org/details/maryhelpofchrist0000hamm",
      "archive.org/details/maryhelpchristi00burkgoog",
    ],
  },
  {
    key: "writings-st-francis-1906",
    title: "The Writings of Saint Francis of Assisi",
    author: "Paschal Robinson, O.F.M. (translator)",
    publisher: "Dolphin Press (Philadelphia)",
    year: "1906",
    url: "https://archive.org/details/cu31924029364787",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/cu31924029364787"],
  },
  {
    key: "confessions-augustine-1838",
    title: "The Confessions of S. Augustine",
    author: "Augustine of Hippo; E. B. Pusey (translator)",
    publisher: "J. H. Parker (Oxford); J. G. and F. Rivington (London)",
    year: "1838",
    url: "https://archive.org/details/confessionsofsau01augu",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/confessionsofsau01augu"],
  },
  {
    key: "way-to-heaven-1849",
    title: "The Way to Heaven: A Manual of Devotion",
    author: "Giovanni Battista Pagani",
    publisher: "J. Burns (London)",
    year: "1849",
    url: "https://archive.org/details/TheWayToHeavenAManualOfDevotion",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/TheWayToHeavenAManualOfDevotion"],
  },
  {
    key: "lasance-religious-1904",
    title: "Prayer-Book for Religious",
    author: "F. X. Lasance",
    publisher: "Benziger Brothers (New York and Cincinnati)",
    year: "1904",
    url: "https://archive.org/details/prayerbookforrel00lasa_0",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/prayerbookforrel00lasa_0"],
  },
  {
    key: "lasance-blessed-sacrament-1913",
    title: "Blessed Sacrament Book",
    author: "F. X. Lasance",
    publisher: "Benziger Brothers (New York)",
    year: "1913",
    url: "https://archive.org/details/BlessedSacramentBook",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/BlessedSacramentBook"],
  },
  {
    key: "lasance-with-god-1911",
    title: "With God: A Book of Prayers and Reflections",
    author: "F. X. Lasance",
    publisher: "Benziger Brothers (New York)",
    year: "1911",
    url: "https://archive.org/details/WithGod",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/WithGod"],
  },
  {
    key: "novenas-poor-clares-1863",
    title: "Novenas, Hymns, and Litanies in Honour of St. Francis of Assisi and St. Clare",
    author: "Religious of the Order of Poor Clares",
    year: "1863",
    url: "https://archive.org/details/NovenasHymnsAndLitanies",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/NovenasHymnsAndLitanies"],
  },
  {
    key: "golden-manual-1865",
    title: "The Golden Manual: Being a Guide to Catholic Devotion, Public and Private",
    publisher: "D. & J. Sadlier (New York and Montreal)",
    year: "1865",
    url: "https://archive.org/details/cihm_49896",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/cihm_49896"],
  },
  {
    key: "anselm-proslogium-1903",
    title: "St. Anselm: Proslogium; Monologium; Cur Deus Homo",
    author: "Anselm of Canterbury; Sidney Norton Deane (translator)",
    publisher: "Open Court Publishing Co. (Chicago)",
    year: "1903",
    url: "https://archive.org/details/stanselmeproslog00anseuoft",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/stanselmeproslog00anseuoft"],
  },
  {
    key: "book-of-novenas-1878",
    title: "A Book of Novenas for the Principal Feasts of the Year",
    publisher: "Kelly, Piet & Co. (Baltimore)",
    year: "1878",
    url: "https://archive.org/details/ABookOfNovenasForThePrincipalFeastsOfTheYear",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/ABookOfNovenasForThePrincipalFeastsOfTheYear"],
  },
  {
    key: "glories-of-mary-1902",
    title: "The Glories of Mary",
    author: "Alphonsus Liguori",
    publisher: "Benziger Brothers (New York)",
    year: "1902",
    url: "https://archive.org/details/gloriesofmary0000ligu_k0b6",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/gloriesofmary0000ligu_k0b6"],
  },
  {
    key: "spiritual-exercises-1914",
    title: "The Spiritual Exercises of St. Ignatius of Loyola",
    author: "Ignatius of Loyola; Elder Mullan, S.J. (translator)",
    publisher: "P. J. Kenedy (New York)",
    year: "1914",
    url: "https://archive.org/details/spiritualexercis00ignauoft",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/spiritualexercis00ignauoft"],
  },
  {
    key: "npnf-augustine-1886",
    title: "A Select Library of the Nicene and Post-Nicene Fathers of the Christian Church, vol. 3",
    author: "Philip Schaff (editor)",
    publisher: "The Christian Literature Co. (New York)",
    year: "1886–1890",
    url: "https://archive.org/details/selectlibraryofn03auguuoft",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/selectlibraryofn03auguuoft"],
  },
  {
    key: "three-hours-agony",
    title: "The Devotion of the Three Hours' Agony on Good Friday",
    author: "Alonso Mesia, S.J.; Herbert Thurston, S.J. (translator)",
    url: "https://archive.org/details/devotion-of-the-three-hours-by-father-alonso-mesia",
    licence: PD_SCAN,
    note: "Internet Archive scan of the printed book: Herbert Thurston's English translation, with his historical introduction (London: Sands, 1899, per the University of Toronto copy).",
    match: ["archive.org/details/devotion-of-the-three-hours-by-father-alonso-mesia"],
  },
  {
    key: "liguori-ascetical-works-1887",
    title: "The Complete Ascetical Works of St. Alphonsus de Liguori, Centenary Edition, vol. 6",
    author: "Alphonsus Liguori; Eugene Grimm (editor)",
    publisher: "Benziger Brothers (New York)",
    year: "1887",
    url: "https://archive.org/details/alphonsusworks06alfouoft",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/alphonsusworks06alfouoft"],
  },
  {
    key: "novena-lourdes-1876",
    title: "Novena to Our Lady of Lourdes",
    publisher: "Murphy & Co. (Baltimore)",
    year: "1876",
    url: "https://archive.org/details/novenatoourladyo00unse",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/novenatoourladyo00unse"],
  },
  {
    key: "novena-mount-carmel-1852",
    title: "A Novena in Honour of the Most Blessed Virgin Mary of Mount Carmel",
    publisher: "Burns and Lambert (London)",
    year: "1852",
    url: "https://archive.org/details/ANovenaInHonourOfTheMostBVM",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/ANovenaInHonourOfTheMostBVM"],
  },
  {
    key: "hammer-st-anthony-1908",
    title: "Devotion to St. Anthony of Padua: The Novena of Nine Tuesdays",
    author: "Bonaventure Hammer, O.F.M.",
    publisher: "Young Men's Sodality of St. Francis Church (Cincinnati)",
    year: "1908",
    url: "https://archive.org/details/devotiontostanth00hamm",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/devotiontostanth00hamm"],
  },
  {
    key: "novena-st-teresa-1852",
    title: "A Novena in Honour of the Glorious Mother St. Teresa of Jesus",
    publisher: "Richardson and Son (London, Dublin and Derby)",
    year: "1852",
    url: "https://archive.org/details/NovenaInHonourOfTheGloriousMotherStTeresaOfJesus",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/NovenaInHonourOfTheGloriousMotherStTeresaOfJesus"],
  },
  {
    key: "roman-martyrology-1916",
    title: "The Roman Martyrology",
    publisher: "John Murphy (Baltimore)",
    year: "1916",
    url: "https://archive.org/details/romanmartyrology00cathuoft",
    licence: PD_SCAN,
    note: ARCHIVE,
    match: ["archive.org/details/romanmartyrology00cathuoft"],
  },
];

/** Works and collections read on the web, and the datasets the site is built on. */
const WORKS: Source[] = [
  {
    key: "catechism",
    title: "Catechism of the Catholic Church",
    edition: "Second edition",
    publisher: "Libreria Editrice Vaticana",
    year: "1997",
    url: "https://www.vatican.va/archive/ENG0015/_INDEX.HTM",
    licence: "copyright-quoted",
    match: [
      "vatican.va/archive/ENG0015",
      "vatican.va/archive/catechism",
      "vatican.va/archive/compendium_ccc",
    ],
  },
  {
    key: "catholic-encyclopedia-1913",
    title: "The Catholic Encyclopedia",
    author: "Charles G. Herbermann and others (editors)",
    publisher: "Robert Appleton Company (New York)",
    year: "1907–1914",
    url: "https://www.newadvent.org/cathen/",
    licence: "public-domain",
    note: "Read in the New Advent and Wikisource transcriptions.",
    match: ["newadvent.org/cathen", "en.wikisource.org/wiki/Catholic_Encyclopedia_(1913)"],
  },
  {
    key: "church-fathers-newadvent",
    title: "The Fathers of the Church (Ante-Nicene and Nicene and Post-Nicene Fathers)",
    author:
      "Alexander Roberts, James Donaldson, A. Cleveland Coxe, Philip Schaff and Henry Wace (editors)",
    publisher: "Christian Literature Publishing Co. (Buffalo and New York)",
    year: "1885–1900",
    url: "https://www.newadvent.org/fathers/",
    licence: "public-domain",
    note: "Read in the New Advent transcription.",
    match: ["newadvent.org/fathers"],
  },
  {
    key: "summa-theologiae-1920",
    title: "Summa Theologiae",
    author: "Thomas Aquinas; Fathers of the English Dominican Province (translators)",
    edition: "Second and revised edition",
    year: "1920",
    url: "https://www.newadvent.org/summa/",
    licence: "public-domain",
    note: "Read in the New Advent transcription.",
    match: ["newadvent.org/summa"],
  },
  {
    key: "douay-rheims-1899",
    title: "The Holy Bible, Douay-Rheims Version, Challoner Revision",
    edition: "American edition",
    publisher: "John Murphy Company (Baltimore)",
    year: "1899",
    url: "https://ebible.org/engDRA/",
    licence: "public-domain",
    note: "The text of every reading and Scripture prayer. Taken from ebible.org's transcription (engDRA) and corrected against thirteen scanned printings from 1821 to 1971, among them Benziger 1899 (archive.org/details/holybibletransla00denv).",
    match: [
      "ebible.org",
      "drbo.org",
      "newadvent.org/bible",
      "archive.org/details/holybibletransla00denv",
    ],
  },
  {
    key: "lectionary-felix-just",
    title: "Catholic Lectionary Website",
    author: "Felix Just, S.J.",
    url: "https://catholic-resources.org/Lectionary/",
    licence: "copyright-linked",
    credit: "Material provided by Rev. Felix Just, S.J., at https://catholic-resources.org",
    note: "Which readings the Lectionary assigns to each day.",
    match: ["catholic-resources.org"],
  },
  {
    key: "catholic-daily-readings-dataset",
    title: "catholic-daily-readings (dataset)",
    author: "westhong",
    url: "https://github.com/westhong/catholic-daily-readings",
    licence: "facts",
    note: "Lectionary citations by date (which passages are read on which day), cross-checked against the USCCB calendars.",
    match: ["github.com/westhong/catholic-daily-readings"],
  },
  {
    key: "litcal-api",
    title: "Liturgical Calendar API",
    author: "John Romano D'Orazio",
    url: "https://litcal.johnromanodorazio.com/",
    licence: "facts",
    note: "Dates and ranks of celebrations of the General Roman Calendar and the calendar of the United States.",
    match: ["litcal.johnromanodorazio.com"],
  },
  {
    key: "openstreetmap",
    title: "OpenStreetMap",
    author: "OpenStreetMap contributors",
    url: "https://www.openstreetmap.org/copyright",
    licence: "odbl",
    credit: "© OpenStreetMap contributors",
    note: "Names, places and addresses of the churches in the parish directory, with Nominatim for address look-ups. The data is available under the Open Database License from openstreetmap.org.",
    match: ["openstreetmap.org", "nominatim.openstreetmap.org", "osm.org"],
  },
  {
    key: "roman-missal-icel-2010",
    title: "The Roman Missal, English translation",
    author: "International Commission on English in the Liturgy",
    year: "2010",
    url: "https://www.icel.org/",
    licence: "copyright-quoted",
    credit:
      "Excerpts from the English translation of The Roman Missal © 2010, International Commission on English in the Liturgy Corporation. All rights reserved.",
    note: "The Creeds, the Confiteor and the people's responses at Mass, in the wording prayed in English today.",
    match: ["icel.org"],
  },
  {
    key: "wikipedia",
    title: "Wikipedia, the free encyclopedia",
    publisher: "Wikimedia Foundation",
    url: "https://www.wikipedia.org/",
    licence: "cc-by-sa-4",
    note: "Some saints' and popes' texts were first written from Wikipedia articles. Each such page names its article here, and every one is being replaced by original writing from the Church's own sources.",
    match: ["wikipedia.org"],
  },
  {
    key: "wikidata",
    title: "Wikidata",
    publisher: "Wikimedia Foundation",
    url: "https://www.wikidata.org/",
    licence: "cc0",
    note: "Used to find and identify records; being replaced by the Church's own records.",
    match: ["wikidata.org"],
  },
  {
    key: "seven-sacraments-altarpiece-1440",
    title: "The Seven Sacraments Altarpiece",
    author: "Rogier van der Weyden",
    publisher: "Royal Museum of Fine Arts Antwerp (KMSKA)",
    year: "c. 1440–1445",
    url: "https://commons.wikimedia.org/wiki/Category:Seven_Sacraments_Altarpiece",
    licence: "public-domain",
    note: "The painting itself is in the public domain. Details of it, one for each sacrament, appear on the sacrament cards in the Via Fidei apps.",
    match: ["commons.wikimedia.org/wiki/Category:Seven_Sacraments_Altarpiece"],
  },
];

/** Websites cited as a whole or for single pages, by host. */
const SITES: Source[] = [
  {
    key: "vatican-va",
    title: "The Holy See",
    publisher: "Dicastero per la Comunicazione – Libreria Editrice Vaticana",
    url: "https://www.vatican.va/",
    licence: "copyright-quoted",
    note: "Documents, homilies and addresses of the Popes and the Roman Curia. Quotations are short and credited; full texts are linked.",
    match: ["vatican.va"],
  },
  {
    key: "press-vatican-va",
    title: "Holy See Press Office, Bulletin",
    url: "https://press.vatican.va/",
    licence: "copyright-linked",
    match: ["press.vatican.va"],
  },
  {
    key: "vatican-news",
    title: "Vatican News",
    publisher: "Dicastero per la Comunicazione",
    url: "https://www.vaticannews.va/",
    licence: "copyright-linked",
    match: ["vaticannews.va"],
  },
  {
    key: "vatican-state",
    title: "Vatican City State",
    url: "https://www.vaticanstate.va/",
    licence: "copyright-linked",
    match: ["vaticanstate.va"],
  },
  {
    key: "vatican-museums",
    title: "Vatican Museums",
    url: "https://www.museivaticani.va/",
    licence: "copyright-linked",
    match: ["museivaticani.va"],
  },
  {
    key: "usccb",
    title: "United States Conference of Catholic Bishops",
    url: "https://www.usccb.org/",
    licence: "copyright-linked",
    note: "Including the daily readings pages (bible.usccb.org), linked for each day.",
    match: ["usccb.org"],
  },
  {
    key: "new-advent",
    title: "New Advent",
    author: "Kevin Knight",
    url: "https://www.newadvent.org/",
    licence: "copyright-linked",
    match: ["newadvent.org"],
  },
  {
    key: "ewtn",
    title: "EWTN (Eternal Word Television Network)",
    url: "https://www.ewtn.com/",
    licence: "copyright-linked",
    match: ["ewtn.com"],
  },
  {
    key: "ewtn-news",
    title: "EWTN News",
    url: "https://www.ewtnnews.com/",
    licence: "copyright-linked",
    match: ["ewtnnews.com"],
  },
  {
    key: "ncregister",
    title: "National Catholic Register",
    url: "https://www.ncregister.com/",
    licence: "copyright-linked",
    match: ["ncregister.com"],
  },
  {
    key: "catholic-culture",
    title: "CatholicCulture.org",
    publisher: "Trinity Communications",
    url: "https://www.catholicculture.org/",
    licence: "copyright-linked",
    match: ["catholicculture.org"],
  },
  {
    key: "catholic-online",
    title: "Catholic Online",
    url: "https://www.catholic.org/",
    licence: "copyright-linked",
    match: ["catholic.org"],
  },
  {
    key: "newman-reader",
    title: "Newman Reader",
    publisher: "National Institute for Newman Studies",
    url: "https://www.newmanreader.org/",
    licence: "public-domain",
    note: "Transcriptions of John Henry Newman's works (nineteenth-century editions).",
    match: ["newmanreader.org"],
  },
  {
    key: "preces-latinae",
    title: "Preces Latinae",
    titleLang: "la",
    url: "https://www.preces-latinae.org/",
    licence: "copyright-linked",
    note: "Latin texts of traditional prayers, with their printed sources.",
    match: ["preces-latinae.org"],
  },
  {
    key: "gcatholic",
    title: "GCatholic.org",
    url: "https://gcatholic.org/",
    licence: "copyright-linked",
    match: ["gcatholic.org"],
  },
  {
    key: "ccel",
    title: "Christian Classics Ethereal Library",
    publisher: "Calvin University",
    url: "https://www.ccel.org/",
    licence: "public-domain",
    note: "Transcriptions of public-domain books.",
    match: ["ccel.org"],
  },
  {
    key: "gutenberg",
    title: "Project Gutenberg",
    url: "https://www.gutenberg.org/",
    licence: "public-domain",
    note: "Transcriptions of public-domain books.",
    match: ["gutenberg.org"],
  },
  {
    key: "university-of-dayton",
    title: "University of Dayton, The Marian Library",
    url: "https://udayton.edu/imri/",
    licence: "copyright-linked",
    match: ["udayton.edu"],
  },
  {
    key: "ust-philippines",
    title: "University of Santo Tomas",
    url: "https://www.ust.edu.ph/",
    licence: "copyright-linked",
    match: ["ust.edu.ph"],
  },
  {
    key: "marian-fathers",
    title: "Marian Fathers of the Immaculate Conception (The Divine Mercy)",
    url: "https://www.thedivinemercy.org/",
    licence: "copyright-linked",
    match: ["thedivinemercy.org", "marian.org"],
  },
  {
    key: "fatima-sanctuary",
    title: "Sanctuary of Fátima",
    url: "https://www.fatima.pt/",
    licence: "copyright-linked",
    match: ["fatima.pt"],
  },
  {
    key: "opus-dei",
    title: "Opus Dei",
    url: "https://opusdei.org/",
    licence: "copyright-linked",
    match: ["opusdei.org"],
  },
  {
    key: "dominicans",
    title: "Order of Preachers (Dominicans)",
    url: "https://www.op.org/",
    licence: "copyright-linked",
    match: ["op.org"],
  },
  {
    key: "aleteia",
    title: "Aleteia",
    url: "https://aleteia.org/",
    licence: "copyright-linked",
    match: ["aleteia.org"],
  },
  {
    key: "miracle-hunter",
    title: "The Miracle Hunter",
    author: "Michael O'Neill",
    url: "https://www.miraclehunter.com/",
    licence: "copyright-linked",
    match: ["miraclehunter.com"],
  },
  {
    key: "catholic-doors",
    title: "CatholicDoors.com",
    url: "https://www.catholicdoors.com/",
    licence: "copyright-linked",
    match: ["catholicdoors.com"],
  },
  {
    key: "roman-martyrology-online",
    title: "The Roman Martyrology (online transcription)",
    url: "https://www.roman-martyrology.brandt.id.au/",
    licence: "public-domain",
    match: ["roman-martyrology.brandt.id.au"],
  },
];

export const CATALOGUE: readonly Source[] = [...BOOKS, ...WORKS, ...SITES];

/** Sources every reader of the readings and calendar pages relies on. */
export const SITE_WIDE_SOURCE_KEYS: readonly string[] = [
  "douay-rheims-1899",
  "lectionary-felix-just",
  "catholic-daily-readings-dataset",
  "usccb",
  "litcal-api",
  "openstreetmap",
];

const BY_KEY = new Map(CATALOGUE.map((s) => [s.key, s]));

export function sourceByKey(key: string): Source | undefined {
  return BY_KEY.get(key);
}

/** "https://www.Example.org/a/b?x" -> "example.org/a/b" (prefix-matching form). */
export function matchForm(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    return `${host}${u.pathname.replace(/\/+$/, "")}`;
  } catch {
    return null;
  }
}

const PREFIXES: ReadonlyArray<{ prefix: string; source: Source }> = CATALOGUE.flatMap((source) =>
  source.match.map((prefix) => ({ prefix: prefix.toLowerCase(), source })),
).sort((a, b) => b.prefix.length - a.prefix.length);

/**
 * The catalogue source a cited URL belongs to, or null. A prefix matches at a path or
 * host boundary only ("vatican.va" matches "w2.vatican.va/x", not "notvatican.va").
 */
export function sourceForUrl(url: string): Source | null {
  const form = matchForm(url)?.toLowerCase();
  if (!form) return null;
  for (const { prefix, source } of PREFIXES) {
    if (prefixMatches(form, prefix)) return source;
  }
  return null;
}

function prefixMatches(form: string, prefix: string): boolean {
  const slash = prefix.indexOf("/");
  const prefixHost = slash === -1 ? prefix : prefix.slice(0, slash);
  const prefixPath = slash === -1 ? "" : prefix.slice(slash);
  const formSlash = form.indexOf("/");
  const host = formSlash === -1 ? form : form.slice(0, formSlash);
  const path = formSlash === -1 ? "" : form.slice(formSlash);
  if (host !== prefixHost && !host.endsWith(`.${prefixHost}`)) return false;
  if (!prefixPath) return true;
  return path === prefixPath || path.startsWith(`${prefixPath}/`);
}

/**
 * A source for a cited website the catalogue does not describe yet: named by its host,
 * so every source used is still listed. Its licence is not assumed: only a link.
 */
export function hostSource(url: string): Source | null {
  const form = matchForm(url);
  if (!form) return null;
  const host = form.split("/")[0]!;
  return {
    key: `site-${host.replace(/[^a-z0-9]+/g, "-")}`,
    title: host,
    url: `https://${host}/`,
    licence: "copyright-linked",
    match: [host],
  };
}

/** The catalogue source for a URL, else its host source. */
export function resolveSource(url: string): Source | null {
  return sourceForUrl(url) ?? hostSource(url);
}

/** Sorting form: leading articles dropped, diacritics folded, lower case. */
export function sortForm(title: string): string {
  return title
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/^(the|a|an)\s+/i, "")
    .toLowerCase();
}

/** The index letter of a source: A–Z, or "#" for anything else (digits, other scripts). */
export function letterOf(title: string): string {
  const first = sortForm(title).charAt(0).toUpperCase();
  return /^[A-Z]$/.test(first) ? first : "#";
}
