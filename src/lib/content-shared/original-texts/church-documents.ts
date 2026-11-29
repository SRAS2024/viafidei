/**
 * Church documents whose summary was quoted from Wikipedia, rewritten by the editors from
 * the document itself on vatican.va (read 2026-11-28). Migration 0123 stores each; this
 * file is the record of what was written and from which text, and a test keeps the two
 * equal. Each summary states only what the document says of itself (its date, addressees,
 * teaching and decrees); claims about it found only elsewhere were left out.
 *
 * `provenance.summary` becomes "original", so no Wikipedia credit is owed. The Wikidata
 * entity stays in `citations` as the record's identity (the import matches on it), and
 * is not shown as a source (item-sources.ts).
 */
export interface OriginalDocumentSummary {
  slug: string;
  summary: string;
  /** The English text on vatican.va the summary was written from; also the full-text link. */
  canonicalUrl: string;
  /** The opening words of the Wikipedia summary it replaces (the migration's guard). */
  replacesPrefix: string;
}

export const ORIGINAL_DOCUMENT_SUMMARIES: readonly OriginalDocumentSummary[] = [
  {
    slug: "maximum-illud",
    summary:
      "Benedict XV's apostolic letter of 30 November 1919 on spreading the faith throughout the world. Recalling Christ's command to preach the Gospel to all creation, the Pope speaks first to the bishops and other heads of the missions, then to the missionaries themselves. Every mission, he insists, must form a thoroughly educated clergy drawn from its own people, because the Church is a stranger to no nation. Missionaries are never to serve the ambitions of the country they came from in place of the Gospel, and must learn to speak the language of the people they serve. He commends to all Catholics the Society for the Propagation of the Faith and the Association of the Holy Childhood.",
    canonicalUrl:
      "https://www.vatican.va/content/benedict-xv/en/apost_letters/documents/hf_ben-xv_apl_19191130_maximum-illud.html",
    replacesPrefix: "Maximum illud is an apostolic letter issued by Pope Benedict XV",
  },
  {
    slug: "vehementer-nos",
    summary:
      "Pius X's encyclical of 11 February 1906 to the bishops, clergy and people of France, written just after the French law separating Church and State. The Pope rejects as false the thesis that Church and State ought to be kept apart, since society, and not only each person in private, owes God public and social worship. He protests that France ended its Concordat with the Holy See by its own act and without notice; that the law gives the oversight of worship to associations of lay people instead of to the bishops; and that it takes from the Church property given for worship, for the dead, for schools and for works of charity. By his apostolic authority he reproves and condemns the law.",
    canonicalUrl:
      "https://www.vatican.va/content/pius-x/en/encyclicals/documents/hf_p-x_enc_11021906_vehementer-nos.html",
    replacesPrefix: "Vehementer Nos was a papal encyclical promulgated by Pope Pius X",
  },
  {
    slug: "munificentissimus-deus",
    summary:
      "Pius XII's apostolic constitution of 1 November 1950, All Saints' Day of the Holy Year. The Pope traces the Church's belief in Mary's bodily Assumption through the centuries and recalls the many petitions for its definition from the faithful and from bishops throughout the world. He shows how closely this privilege is bound to her Immaculate Conception, defined by Pius IX. Then, by the authority of Christ, of the Apostles Peter and Paul, and by his own authority, he defines as a dogma revealed by God that the Immaculate Mother of God, the ever Virgin Mary, having completed the course of her earthly life, was assumed body and soul into heavenly glory.",
    canonicalUrl:
      "https://www.vatican.va/content/pius-xii/en/apost_constitutions/documents/hf_p-xii_apc_19501101_munificentissimus-deus.html",
    replacesPrefix: "Munificentissimus Deus is an apostolic constitution published in 1950",
  },
  {
    slug: "divinum-illud-munus",
    summary:
      "Leo XIII's encyclical of 9 May 1897 on the Holy Spirit. Late in his life the Pope dedicates all the work of his pontificate to the Holy Spirit and sets out the Church's teaching on Him: sent by the Father and the Son, He completes the work Christ began, gives life to the whole Church, and by grace dwells in the souls of the just as in a temple. Leo asks the faithful to pray to the Holy Spirit and call on His help, and he decrees that every year a novena be made before Pentecost in all parish churches, with indulgences for those who take part.",
    canonicalUrl:
      "https://www.vatican.va/content/leo-xiii/en/encyclicals/documents/hf_l-xiii_enc_09051897_divinum-illud-munus.html",
    replacesPrefix: "Divinum illud munus is an encyclical issued by Pope Leo XIII",
  },
];
