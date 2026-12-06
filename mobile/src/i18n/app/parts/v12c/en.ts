/**
 * Stream C (1.2): the content pages (section lists, cards, item pages, calendar) in the website's look, and section search.
 * Spread after the base dictionary and the 1.1 parts (../../en.ts), so a key here wins: a key that
 * changes a base word must be listed in ./overrides.ts. Every language file of this part has
 * exactly these keys (a missing or extra one is a type error).
 */
export const v12cen = {
  "box.prayDaily": "Pray this daily",
  "box.prayDailyHint": "Adds it to Praying in My Content, with a reminder every day.",
  "box.prayDailyOnHint":
    "It is in Praying, in My Content. Opens its reminder: the time, the days, or remove it.",
  "box.prayDailyAdded": "Added to Praying in My Content. A reminder comes every day at {time}.",
  "box.prayNovena": "Pray this novena",
  "box.prayNovenaHint": "Adds its nine days to Praying in My Content, with a reminder each day.",
  "box.prayNovenaAdded":
    "Added to Praying in My Content for nine days, until {date}. A reminder comes each day at {time}.",
  "box.setParish": "Set as my parish",
  "box.setParishHint": "Shows it in the My Parish tab.",
  "box.setParishOnHint": "It is your parish, in the My Parish tab. Asks before removing it.",
  "box.removeParishConfirm": "Remove this as your parish?",
  "box.parishRemoved": "{name} is no longer your parish.",
  "hero.ourLady.eyebrow": "The Blessed Virgin Mary",
  "hero.ourLady.subtitle": "The different titles of Mary, the Mother of God.",
  "hero.doctors.eyebrow": "The Church's great teachers",
  "hero.doctors.subtitle":
    "A Doctor of the Church is a saint recognized by the Church for an eminent contribution to theology or doctrine through their writing, teaching, and holiness.",
  "hero.popes.eyebrow": "The Roman Pontiffs",
  "hero.popes.subtitle": "The successors of Saint Peter.",
  "hero.rites.eyebrow": "The Catholic Church",
  "hero.rites.subtitle":
    "The liturgical traditions of the one Catholic Church — the Latin (Roman) Rite and the Eastern Catholic rites — each with its own history.",
  "hero.documents.eyebrow": "The Magisterium",
  "hero.documents.subtitle":
    "Encyclicals, council documents, the Catechism, and Canon Law — each linked to its official source.",
  "hero.novenas.eyebrow": "Nine days of prayer",
  "hero.novenas.subtitle":
    "A novena is a prayer made over nine days, most often in a row, to ask a particular grace or to prepare for a feast. It follows the nine days the Apostles spent in prayer with Mary between the Ascension and Pentecost.",
  "hero.parishes.subtitle":
    "Catholic parishes, chapels, shrines, cathedrals, and basilicas — use your location to find the nearest.",
  "hero.history.title": "Church History",
  "hero.sacraments.initiation": "Sacraments of Christian Initiation",
  "hero.sacraments.healing": "Sacraments of Healing",
  "hero.sacraments.service": "Sacraments at the Service of Communion",
  "sacrament.baptism": "Baptism",
  "sacrament.confirmation": "Confirmation",
  "sacrament.eucharist": "Holy Communion",
  "sacrament.confession": "Confession",
  "sacrament.anointing": "Anointing of the Sick",
  "sacrament.holyOrders": "Holy Orders",
  "sacrament.matrimony": "Matrimony",
  "scope.in": "In {section}",
  "scope.everywhere": "Search all of Via Fidei",
  "scope.searchIn": "Search {section}",
  "parishes.showDirectory": "Show the full directory",
  "parishes.directionsTo": "Get directions to {name}",
  "scope.everywhereHint": "Looks in every part of Via Fidei, not only this section.",
  "scope.everywhereDone": "Now searching all of Via Fidei.",
  "hero.calendar.eyebrow": "The Church's Year",
  "hero.calendar.subtitle": "The annual cycle of seasons and days observed in Christian tradition.",
  "box.setParishNamed": "Set as my parish: {name}",
  "parish.directions": "Get directions",
  "parishes.mapsSearch": "Look it up in Maps",
  "parishes.mapsSearchFor": "Look it up in Maps: {name}",
  "parishes.mapsSearchHint": "Searches for this place in Maps.",
  "parishes.directoryCount": "{count} parishes in the directory.",
  "scope.filtered": "Filter: {filter}",
  "scope.clearFilter": "Remove filter",
  "scope.clearFilterHint": "Searches the whole section.",
  "scope.clearFilterDone": "Filter removed. Searching the whole section.",
  "calendar.cycleYear": "Year {cycle}",
  "calendar.lectionary": "Lectionary {number}",
} as const;

export type V12CKey = keyof typeof v12cen;
export type V12CDict = Record<V12CKey, string>;
