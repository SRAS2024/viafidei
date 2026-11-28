# Via Fidei API v1 (contract for the iOS and Android apps)

Status: **contract v1.0, 2026-11-28.** Part 1 (read API, pray-along, offline) is implemented on
branch `claude/vf-api-2026-11-28`; part 2 (auth, account, favorites, settings) is specified here
and is built next on the same contract. Anything not written here is not promised.

The apps talk only to `https://etviafidei.com/api/v1/*`. The website's own JSON routes
(`/api/prayers`, `/api/readings`, …) are internal to the website and may change without notice.

---

## 1. Rules that apply to every endpoint

### 1.1 Transport

- HTTPS only, JSON (`application/json; charset=utf-8`), UTF-8, dates as ISO 8601
  (`2026-11-28` for civil dates, `2026-11-28T14:03:11.000Z` for instants).
- All part-1 endpoints are `GET` (and `HEAD`) and need no account.
- Unknown query parameters are ignored. A parameter with an invalid value is a 400 (§1.5),
  except `page` / `pageSize`, which are clamped.
- Send `User-Agent: ViaFidei/<version> (<ios|android>; <os version>)` and
  `X-Client: viafidei-ios/<build>` or `viafidei-android/<build>` (used only for diagnostics
  and per-client rate-limit tuning).

### 1.2 Language

- `lang` query parameter: one of `en es fr it de pt pl la tl vi ko zh` (the 12 site
  languages). Without it, `Accept-Language` is negotiated; without that, `en`.
- Every response carries `Content-Language` and `Vary: Accept-Language`.
- Content is stored in English (prayers' Latin and Greek are stored as received texts).
  For es fr it de pt pl tl vi zh the server returns the machine translation where it has one
  and English where it does not yet; Korean has no machine-translation model and gets
  English; Latin readers get the received Latin where a prayer has it and English otherwise.
  **The API always says which is which** (§3.3); an app must show the flag, never hide it.
- Parish names are never translated; names in a script the reader does not read come
  transliterated with the original beside them (`titleOriginal`).
- Person names (saints, popes, doctors) are never machine-translated.

### 1.3 Identity, URLs, share links

- Every item has a stable `id` (opaque string, today a cuid; never parse it), a `type`
  (§2) and a `slug`. `id` survives title changes; `slug` is the public URL key and is also
  stable. Store `id` for favorites and offline copies, and keep `type`+`slug` beside it.
- `url` is the canonical public page (`https://etviafidei.com/prayers/hail-mary`); use it
  for Share. Universal links / App Links on that host open the app at the same item.
- `GET /api/v1/items/by-id/{id}` resolves an id; `GET /api/v1/items/{type}/{slug}` a slug.

### 1.4 Caching and conditional requests

- Every 200 carries a strong `ETag`. Send it back as `If-None-Match`; an unchanged
  resource answers `304 Not Modified` with no body (it still counts against rate limits,
  at a tenth of the cost — see §1.6).
- `Cache-Control` per endpoint:

| Endpoint group                                  | Cache-Control                                                    |
| ----------------------------------------------- | ---------------------------------------------------------------- |
| catalog, section lists, history, items, bundles | `public, max-age=60, s-maxage=300, stale-while-revalidate=600`   |
| search                                          | `public, max-age=30, s-maxage=60, stale-while-revalidate=300`    |
| today, readings                                 | `public, max-age=300, s-maxage=600, stale-while-revalidate=3600` |
| parishes near                                   | `private, max-age=60` (coordinates are personal)                 |
| changes                                         | `no-cache` (always revalidate; ETag still applies)               |
| pray-along playlist                             | `private, no-store`                                              |
| clip audio with matching `?v=`                  | `public, max-age=31536000, immutable`                            |
| everything signed in (part 2)                   | `private, no-store`                                              |

### 1.5 Errors

Every error has the same body and a real HTTP status (the website's "soft 404" never
applies to the API):

```json
{ "error": { "code": "not_found", "message": "No published prayer has this slug." } }
```

| Status | `code`            | When                                                                            |
| ------ | ----------------- | ------------------------------------------------------------------------------- |
| 400    | `invalid_request` | a parameter failed validation; `error.issues: [{ path, message }]` lists which  |
| 401    | `unauthorized`    | (part 2) no/expired/revoked token                                               |
| 403    | `forbidden`       | (part 2) token valid but not allowed                                            |
| 404    | `not_found`       | unknown type, slug, id, section, or no audio exists for this text               |
| 409    | `conflict`        | (part 2) e.g. email already registered                                          |
| 410    | `withdrawn`       | the item existed and was withdrawn; `error.id` is its id. Delete offline copies |
| 422    | `unprocessable`   | (part 2) well-formed but refused (weak password, …)                             |
| 429    | `rate_limited`    | `error.retryAfter` (seconds) and the `Retry-After` header                       |
| 500    | `server_error`    | unexpected; retry with backoff                                                  |
| 503    | `unavailable`     | a dependency is down; `Retry-After` when known                                  |

`message` is English and for logs only. Apps show their own localized words for each `code`.

### 1.6 Rate limits

Fixed windows, keyed per client IP for anonymous calls and per account token once signed in
(part 2; a signed-in call is never keyed by IP, so many members behind one carrier NAT do
not share a budget). Every response carries `X-RateLimit-Limit`, `X-RateLimit-Remaining`,
`X-RateLimit-Reset` (epoch seconds); a 429 also carries `Retry-After`.

| Policy      | Limit (anonymous, per IP)       | Limit (signed in, per token) | Endpoints                                                                                 |
| ----------- | ------------------------------- | ---------------------------- | ----------------------------------------------------------------------------------------- |
| `apiRead`   | 600 / min                       | 600 / min                    | catalog, lists, items, history, today, readings, changes, parishes text search and detail |
| `apiSearch` | 60 / min                        | 120 / min                    | search                                                                                    |
| `apiNear`   | 30 / min                        | 60 / min                     | parishes near                                                                             |
| `apiBundle` | 60 / min                        | 120 / min                    | offline bundles                                                                           |
| `prayAlong` | 90 / min                        | 180 / min                    | pray-along playlist                                                                       |
| clip audio  | not limited (immutable, cached) |                              | `/api/pray-along/clip/*`                                                                  |

Back off on 429 by `Retry-After`; never retry a 4xx other than 429 unchanged.

### 1.7 Pagination

`page` (1-based, default 1) and `pageSize` (default 30, max 100; history default 60). Lists
answer:

```json
"page": { "number": 2, "size": 30, "total": 1028, "count": 35 }
```

`count` is the number of pages. Order and filters are exactly the website's. Unlike the
website, a page past the end answers an empty `items` array (so infinite scroll stops)
rather than repeating the last page.

---

## 2. Types and sections

### 2.1 Item types (`type`)

| `type`               | Web page                        | Notes                                            |
| -------------------- | ------------------------------- | ------------------------------------------------ |
| `prayer`             | `/prayers/{slug}`               | litanies are prayers with `prayerType: "litany"` |
| `saint`              | `/saints/{slug}`                |                                                  |
| `marian-title`       | `/our-lady/{slug}`              |                                                  |
| `apparition`         | `/our-lady/{slug}`              |                                                  |
| `pope`               | `/popes/{slug}`                 |                                                  |
| `doctor`             | `/doctors/{slug}`               |                                                  |
| `novena`             | `/novenas/{slug}`               |                                                  |
| `devotion`           | `/devotions/{slug}`             |                                                  |
| `guide`              | `/guides/{slug}`                | Rosary and chaplet guides included               |
| `sacrament`          | `/sacraments/{slug}`            |                                                  |
| `spiritual-practice` | `/spiritual-life/{slug}`        |                                                  |
| `church-document`    | `/liturgy-history/{slug}`       |                                                  |
| `liturgical`         | `/liturgy-history/{slug}`       |                                                  |
| `rite`               | `/rites/{slug}`                 |                                                  |
| `parish`             | `/parishes/{slug}`              | always through the parish presenter (§6)         |
| `history-event`      | `/history#history-event-{slug}` | not a page of its own; listed by §4.3            |

### 2.2 Sections (`section`)

What the website's navigation offers, in its order: `prayers`, `litanies`, `saints`,
`our-lady`, `doctors`, `popes`, `sacraments`, `parishes`, `spiritual-life`, `guides`,
`liturgy`, `rites`, `history`, `church-documents`, `devotions`, `novenas`.

---

## 3. Shared shapes

### 3.1 Item summary (every list and search row)

```jsonc
{
  "id": "cmabc123…",
  "type": "prayer",
  "slug": "hail-mary",
  "title": "Hail Mary", // in the reader's language where translated
  "subtitle": "Marian prayer", // may be "" ; never a label like "Title:"
  "excerpt": "…", // optional: the card text the website shows (guides, devotions, …)
  "meta": ["Marian"], // optional: the card's short facts, as the website words them
  "url": "https://etviafidei.com/prayers/hail-mary",
  "translated": false, // true when title/excerpt are a machine translation
}
```

### 3.2 Item detail envelope

```jsonc
{
  "id": "…",
  "type": "saint",
  "slug": "saint-agnes-of-rome",
  "title": "Saint Agnes of Rome",
  "subtitle": "Virgin and Martyr",
  "version": 7, // increments on every edit
  "updatedAt": "2026-11-20T10:01:02.000Z",
  "url": "https://etviafidei.com/saints/saint-agnes-of-rome",
  "share": { "url": "…", "title": "Saint Agnes of Rome" },
  "language": {
    "requested": "es", // the language asked for
    "shown": "es", // the language most of the text is in ("en" when nothing is translated yet)
    "machineTranslated": true, // some text is a machine translation
    "pending": 3, // units still waiting for the translator (shown in English meanwhile)
  },
  "body": {
    /* type-specific, §5 */
  },
  "related": [
    { "id": "…", "type": "prayer", "slug": "…", "title": "…", "url": "…", "relation": "prayer" },
  ],
  "prayAlong": { "kind": "prayer", "slug": "hail-mary" }, // null when the item has no audio
  "credit": null, // or { "text": "Text from Wikipedia (Agnes of Rome), CC BY-SA 4.0", "url": "https://en.wikipedia.org/wiki/Agnes_of_Rome", "license": "CC BY-SA 4.0", "licenseUrl": "…" }
}
```

`credit`, when present, must be shown at the foot of the item (licence condition). Internal
fields (`_meta`, provenance, citations, verification state, checksums, authority levels,
derived columns) are never returned.

### 3.3 Prayer text (`PrayerText`) and language variants

A prayer anywhere in the API (its own page, a guide's prayers, a novena's, a devotion's)
has one shape:

```jsonc
{
  "id": "…", "slug": "hail-mary", "title": "Hail Mary", "url": "…",
  "shown": "en",                        // code of the variant to show first
  "variants": [
    {
      "code": "en",                     // en, la, el, or the reader's language
      "label": "English",
      "lang": "en",                     // BCP-47 tag the text is written in (set accessibilityLanguage / xml:lang to it)
      "status": "received",             // "received": the stored text in this language (curated English, received Latin/Greek)
                                        // "machine":  a machine translation (vernacular MT, or a machine Latin/Greek fill)
      "preserve": false,                // true for Latin/Greek: never auto-translate, never re-hyphenate
      "text": "Hail Mary, full of grace, …",
      "stanzas": [ { "lines": [ { "kind": "spoken", "runs": [ { "text": "Hail Mary, full of grace,", "role": "text" } ] } ] } ]
    },
    { "code": "la", "label": "Latin", "lang": "la", "status": "received", "preserve": true, "text": "Ave Maria, …", "stanzas": [ … ] }
  ]
}
```

- `stanzas` is the server's typed parse of `text` (line kinds `spoken | versicle | response |
rubric | note | heading`; run roles `text | response | rubric | note | symbol | separator`;
  optional `marker` such as "V." / "R." and `markerHangs`). Render it; fall back to `text`.
- Rubrics and notes are not spoken by pray-along and should be styled as instructions.
- `status: "machine"` must be visible to the reader (e.g. "Machine translation") and
  announced by VoiceOver/TalkBack with the text.

### 3.4 Embedded prayers

Guides, novenas, devotions, spiritual practices and Marian titles carry `prayers:
PrayerText[]` (resolved server-side: the listed prayers plus the building-block prayers
the text names, in the order they are prayed), and each text block that names a prayer
carries `mentions: [{ slug, start, end }]` (UTF-16 offsets into that block's text) so the
app can make the name a button that opens the prayer in place, as the website does.

---

## 4. Read endpoints (part 1)

### 4.1 `GET /api/v1/catalog`

The sections, their filters and counts, as the website shows them.

```jsonc
{
  "sections": [
    {
      "key": "prayers", "title": "Prayers", "url": "https://etviafidei.com/prayers",
      "types": ["prayer"], "count": 1028, "searchable": true,
      "defaultFilter": null,
      "filters": [ { "key": "marian", "label": "Marian", "count": 103 }, … ]
    },
    { "key": "our-lady", "title": "Our Lady", "types": ["marian-title", "apparition"], "count": 113,
      "defaultFilter": "titles",
      "filters": [ { "key": "titles", "label": "Marian Titles", "count": 61 }, { "key": "apparitions", … }, { "key": "all", … } ] },
    { "key": "history", "types": ["history-event", "church-document"], "filters": [ { "key": "councils", … } ], "eras": [ { "key": "apostolic", "label": "…", "range": "33–100", "count": 120 } ] }
  ],
  "updatedAt": "…"       // newest publish across the catalog
}
```

Filters with no items are omitted, as the website's chips are.

### 4.2 `GET /api/v1/sections/{section}/items`

Query: `filter`, `q` (≤100 chars, ≤8 words), `page`, `pageSize`.

- Same order as the website (owner's display orders for prayers, saints, popes, Marian
  titles and apparitions; liturgy by season; others by title), the same filter keys as the
  catalog, and the same search: exact title first, then title starts with the phrase, then
  phrase at a word start, all words in the title, card facts, then prose.
- `our-lady`: default filter `titles`; a search without a filter looks through both
  (`all`). Under `all` titles come first, then apparitions; each row has its `type`.
- `parishes`: `filter` = `parish | cathedral | basilica | shrine | chapel`; rows are parish
  summaries (§6.1).
- `history`: see §4.3 (this path answers the same as `/api/v1/history/events`).

```jsonc
{ "section": "prayers", "filter": null, "q": "", "items": [ /* §3.1 */ ], "page": { … } }
```

### 4.3 `GET /api/v1/history/events`

Query: `theme` (`all beginnings councils doctrine saints schisms marian modern`), `era`,
`q`, `order` (`oldest|newest`), `year` (jump: the page holding the first event of that
year), `page`, `pageSize` (default 60). Events merge the 1,427-event spine and the
published Church documents, as the website's timeline does.

```jsonc
{
  "items": [ {
    "slug": "council-of-nicaea", "type": "history-event", "title": "…", "year": 325,
    "dateLabel": "325", "era": "councils-empire", "eraLabel": "…", "kind": "council", "kindLabel": "Council",
    "location": "Nicaea", "context": "…", "significance": "…",
    "links": [ { "type": "church-document", "slug": "…", "title": "…", "url": "…" } ],
    "url": "https://etviafidei.com/history?event=council-of-nicaea#history-event-council-of-nicaea"
  } ],
  "page": { … }, "eraCounts": { "apostolic": 31, … }, "themeCounts": { "councils": 69, … }
}
```

### 4.4 `GET /api/v1/items/{type}/{slug}` and `GET /api/v1/items/by-id/{id}`

The item detail (§3.2) with the type's body (§5). 404 `not_found` for an unknown slug,
410 `withdrawn` for one that was published and withdrawn.
Query: `lang`.

### 4.5 `GET /api/v1/search`

Query: `q` (required, 1–100 chars), `types` (comma list of §2.1 types; default all),
`page`, `pageSize`.

- One ranked list across every type, **parishes included and ranked like everything
  else**: tier 0 an exact title (ignoring case, accents and a leading "Saint/St."), tier 1
  the title starts with the query, tier 2 the query words as whole words in the title,
  tier 3 full-text relevance. Within a tier, the full-text rank, then title.

```jsonc
{ "q": "rosary", "items": [ { /* §3.1 */ "typeLabel": "Guide", "tier": 0 } ], "page": { … } }
```

### 4.6 `GET /api/v1/today`

Query: `date` (civil date; default today in `tz`), `tz` (IANA zone, default
`America/New_York`), `church` (default `roman`), `country` (ISO-3166 alpha-2), `diocese`
(slug), `lang`.

```jsonc
{
  "date": "2026-11-28",
  "calendar": {
    "church": "roman", "country": "US", "diocese": null,
    "available": true,
    "id": "roman-us",                    // the calendar actually used
    "name": "General Roman Calendar (United States)"
  },
  "day": {
    "season": "ordinary", "seasonLabel": "Ordinary Time",
    "celebration": "Saturday of the Thirty-fourth Week in Ordinary Time",
    "rank": "WEEKDAY", "rankLabel": "Weekday",
    "color": "green", "colorOptions": ["green"], "colorLabel": "Green",
    "sundayCycle": "A", "weekdayCycle": "II", "weekOfSeason": 34,
    "optionalMemorials": [ … ]
  },
  "readings": { "title": "…", "lectionaryNumber": "508", "sections": [ { "kind": "first", "label": "Reading 1", "citation": "Dn 7:15-27", "text": "…" | null } ], "url": "https://etviafidei.com/liturgy/readings?date=2026-11-28", "attribution": { … } },
  "saints": [ /* §3.1 saint summaries for the feast, foundational figures first */ ],
  "prayerOfTheDay": { /* §3.1 prayer summary */ }
}
```

**Calendars other than the Roman.** Until the calendars lane extends the engine, only
`church=roman` with `country=US` (the default) or no country (General Roman Calendar) is
computed. Any other Church answers 200 with:

```jsonc
{ "date": "…", "calendar": { "church": "byzantine", "available": false,
  "message": "The calendar of this Church is not yet available in Via Fidei." },
  "day": null, "readings": null, "saints": [ … ], "prayerOfTheDay": { … } }
```

Roman data is never returned under another Church's name. Another `country` with
`church=roman` answers the General Roman Calendar and says so (`calendar.id:
"roman-general"`, `calendar.note`). `diocese` is accepted and echoed; it changes nothing
until diocesan calendars exist (`calendar.dioceseApplied: false`).
`church` accepts: `roman byzantine maronite chaldean coptic syro-malabar syro-malankara
armenian ethiopic melkite ukrainian ruthenian` and the other Churches `sui iuris` as the
calendars lane adds them; an unknown value is 400.

### 4.7 `GET /api/v1/readings`

Query: `date` (required), `mass` (`vigil|day`), `variant` (`[a-z][a-z-]{0,39}`),
`ascension` (`thursday`), `church`, `country` (same rules as §4.6), `lang` (readings are
English only today; `language.shown` says so).
Answers the readings view the website's readings page shows (`title`, `dateLine`,
`massNote`, `lectionaryNumber`, `sections[]`, `masses[]`, `formularies[]`, `isVigil`,
`hasText`, `sourceUrl`, `sourceName`, `attribution`), with `url` (the readings page) in
place of the page-relative `href`s.

### 4.8 Parishes

- `GET /api/v1/parishes?q=&filter=&page=&pageSize=` — text search (name, town, region),
  exact name first, then the website's order. Rows are §6.1.
- `GET /api/v1/parishes/near?lat=&lon=&radiusKm=&limit=` — `lat` −90..90, `lon` −180..180,
  `radiusKm` 1–800 (default 80), `limit` 1–50 (default 25). Widens like the website
  (asked → 240 km → 800 km → nearest anywhere) and says so (`widened`, `radiusKm`). Rows
  are §6.1 plus `distanceKm` and `distanceMiles`. Rate-limited `apiNear`. Coordinates are
  never logged with an identity.
- `GET /api/v1/parishes/{slug}` — the parish detail (§6.2); identical to
  `/api/v1/items/parish/{slug}`.

### 4.9 `GET /api/v1/changes`

Query: `since` (an instant, or the `next` cursor of the previous call; omitted = from the
beginning), `types` (comma list), `limit` (1–1000, default 500).

```jsonc
{
  "changes": [
    {
      "id": "…",
      "type": "prayer",
      "slug": "hail-mary",
      "version": 4,
      "status": "published",
      "updatedAt": "…",
    },
    { "id": "…", "type": "saint", "slug": "…", "status": "withdrawn", "updatedAt": "…" },
  ],
  "next": "2026-11-28T10:00:00.000Z~cmabc…", // pass as since=
  "hasMore": false,
  "until": "2026-11-28T10:00:00.000Z",
}
```

Ordered by `updatedAt` then `id`, so paging never skips or repeats a row. An offline copy
is current while its `version` equals the feed's; `withdrawn` means delete the copy.
Parishes are included only when `types` names `parish` (there are 270,000).

### 4.10 `GET /api/v1/items/{type}/{slug}/offline`

Everything an item needs offline. Query: `lang`, `voice` (`female|male`, default female),
`rate` (`1|1.25|1.5`, default 1), `chosen` (`la|el`, optional), `set` (Rosary set, for
Rosary guides: `joyful|sorrowful|glorious|luminous`; default all four).

```jsonc
{
  "bundleVersion": "…", // changes when anything inside changes; equals the ETag
  "item": {
    /* §3.2 detail */
  },
  "prayers": [
    /* every PrayerText the item embeds, with all variants (vernacular, Latin, Greek) */
  ],
  "audio": [
    {
      "target": { "kind": "prayer", "slug": "hail-mary", "day": null, "set": null },
      "playlist": {
        /* §4.11 response */
      },
    },
  ],
  "clips": [
    { "url": "https://etviafidei.com/api/pray-along/clip/45b3…?v=mwp81lto", "ready": true },
  ],
}
```

- `audio` holds one playlist per pray-along target the item offers (a prayer: one; a
  novena: one per day; a Rosary guide: one per set; other guides: one).
- `clips` is the distinct list of every clip URL, for downloading. Only `ready: true`
  clips have a `?v=`; download those (immutable). Re-fetch the bundle later for the rest.
- `rate` does not change the audio; it is echoed so the app plays at that speed and
  scales pauses with it if it chooses (the website shortens pauses at higher speeds).

### 4.11 `GET /api/v1/pray-along`

Query: `kind` (`prayer|novena|rosary|guide`), `slug`, `day` (novena, 1-based), `set`,
`chosen`, `lang`, `voice`, `rate`. In part 2 an `Authorization: Bearer` token supplies the
member's saved voice and speed when the parameters are absent; cookies are never read.

```jsonc
{
  "title": "El Santo Rosario", // lock-screen title, in the reader's language
  "lang": "es",
  "voice": "female",
  "rate": 1,
  "total": 41,
  "ready": 41,
  "missing": 0,
  "items": [
    { "type": "clip", "url": "https://etviafidei.com/api/pray-along/clip/…?v=…", "ready": true },
    { "type": "pause", "ms": 3000, "reason": "intention" },
    { "type": "pause", "ms": 1100 },
  ],
}
```

- Honour every `pause.ms` exactly (the 3,000 ms intention pause in particular; the website
  rounds it down, apps must not).
- A clip with `ready: false` has no `?v=`: poll the playlist every 2.5 s (at most 120 s)
  and play what becomes ready; accept a poll only if `items.length` is unchanged.
- `missing: true` on a clip, or `missing > 0`: this text cannot be prayed aloud. Say so.
- 404 `not_found`: this item has no audio at all (not "not ready").
- 429: wait `Retry-After`, then continue; it is not a failure of the audio.
- Clip audio: `GET /api/pray-along/clip/{key}?v={version}` — AAC-LC in MP4, mono 24 kHz,
  Range requests, `ETag`, immutable with a matching `v`; 404 `{"status":"pending"}` while
  not yet made.

---

## 5. Type bodies (`body` of §3.2)

Every text field is a string in the reader's language (or English), with paragraphs
separated by a blank line, unless the shape says otherwise. Absent facts are omitted,
never `null`-filled with labels.

| `type`             | `body`                                                                                                                                                                                                                                                                                                                      |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| prayer             | `{ prayerType, isLitany, category, categoryLabel, prayer: PrayerText }` — the page is the title then the prayer; nothing else is shown                                                                                                                                                                                      |
| saint              | `{ name, status: "saint"\|"blessed"\|"venerable"\|"servant-of-god", patronages: string[], patronageText, feastDay: { month, day, label } \| absent, lived: { born, died, label } \| absent, biography: string[] (paragraphs) }` — the owner's page: name, patronage, feast day, dates lived, biography. No canonization row |
| pope               | `{ name, reign: { start, end, label }, birthName?, background: string[] }`                                                                                                                                                                                                                                                  |
| doctor             | `{ name, doctorTitle?, feastDay?, role?, background: string[] }`                                                                                                                                                                                                                                                            |
| marian-title       | `{ eyebrow, feastDay?, region?, origin: string[], significance: string[], iconography?: string[], prayers: PrayerText[], apparitions: Summary[] }`                                                                                                                                                                          |
| apparition         | `{ eyebrow, status, statusLabel, place, country, year?, feastDay?, background: string[], messages: string[], marianTitle?: Summary }`                                                                                                                                                                                       |
| novena             | `{ summary, timing: [{ label, value }], days: [{ day, title, prayer: { text, mentions }, prayAlong: { kind:"novena", slug, day } }], prayers: PrayerText[], background: string[] }` — day meditations and intention prompts are never sent                                                                                  |
| devotion           | `{ summary, duration?, howToPractice: Block[], practicePrayer?: string, prayers: PrayerText[], background: string[], guide?: Summary }`                                                                                                                                                                                     |
| guide              | see §5.1                                                                                                                                                                                                                                                                                                                    |
| sacrament          | `{ eyebrow, overview: string[], institution, matter, form, minister, recipient, effects: string[], preparation }`                                                                                                                                                                                                           |
| spiritual-practice | `{ eyebrow, summary, facts: [{ label, value }], howToPractice: Block[], prayers: PrayerText[], background: string[] }`                                                                                                                                                                                                      |
| church-document    | `{ documentType, documentTypeLabel, issuedBy, issued: { date, label }, excerpt?: string[], keyThemes: string[], fullTextUrl }`                                                                                                                                                                                              |
| liturgical         | `{ kind, kindLabel, rank?, season?, date?: { month, day, label }, movable, body: string[], saints: Summary[], readings: string[] }`                                                                                                                                                                                         |
| rite               | `{ family?, familyLabel?, entryKind?, region?, faithful?, history: string[], background: string[] }`                                                                                                                                                                                                                        |
| parish             | §6.2                                                                                                                                                                                                                                                                                                                        |

`Block` = `{ kind: "text", text, mentions } | { kind: "spoken", lines: string[] }` — spoken
blocks are words the reader says (set as prayer); text blocks are instructions.

### 5.1 Guides

```jsonc
{
  "kind": "rosary", "eyebrow": "Rosary",
  "summary": "…", "intro": [Block], "whatYouNeed": ["A rosary"], "whenToPray": [Block],
  "durationMinutes": 20, "stepCount": 7,
  "sections": [                          // the page's structure, in order; anchors match the website
    { "id": "guide-steps", "title": "Steps" },
    { "id": "guide-tips", "title": "Tips" },
    { "id": "guide-mysteries", "title": "The Mysteries" },
    { "id": "guide-prayers", "title": "Prayers of this guide" }
  ],
  "steps": [ { "order": 1, "title": "…", "body": [Block], "substeps": [ { "label": "1", "text": "…" } ] } ],
  "tips": ["…"],
  "rosary": {                            // only for Rosary guides
    "todaySet": "glorious",              // by the reader's weekday (pass tz) ; the app may recompute
    "sets": [ { "key": "joyful", "name": "The Joyful Mysteries", "days": "Monday and Saturday",
                "mysteries": [ { "number": 1, "name": "The Annunciation", "scripture": "Luke 1:26-38", "fruit": "Humility" } ],
                "prayAlong": { "kind": "guide", "slug": "how-to-pray-the-rosary", "set": "joyful" } } ]
  },
  "prayers": [ PrayerText ],             // "Prayers of this guide", each an accordion, in the order prayed
  "prayersOrdered": true
}
```

`steps` are open (not accordions); each prayer in `prayers` is an accordion; a prayer named
in a step opens in place via `mentions`.

---

## 6. Parishes (one presenter)

Every parish payload in the API — list rows, near-me rows, search rows, detail, favorites,
offline — passes through ONE server presenter (`presentParish`). Fields a later
verification step withholds disappear from every endpoint at once.

### 6.1 Parish summary

```jsonc
{
  "id": "…",
  "type": "parish",
  "slug": "…",
  "title": "Blessed Trinity Catholic Church",
  "titleOriginal": null,
  "designation": "parish",
  "designationLabel": "Parish",
  "place": "Jacksonville, Florida",
  "country": "United States",
  "countryCode": "US",
  "url": "…",
  "location": { "lat": 30.28, "lon": -81.56 },
}
```

### 6.2 Parish detail (`body`)

```jsonc
{
  "name": "…", "nameOriginal": null, "nameLang": "en",
  "designation": "parish", "designationLabel": "Parish",
  "addressLines": ["10472 Beach Boulevard", "Jacksonville, Florida 32246", "United States"],
  "addressLang": "en",
  "location": { "lat": …, "lon": … } ,
  "directions": { "query": "…", "appleMapsUrl": "https://maps.apple.com/?…", "googleMapsUrl": "https://www.google.com/maps/search/?api=1&query=…" },
  "diocese": "…",
  "phone": "…", "website": "https://…",
  "massTimes": "…", "confessionTimes": "…",
  "attribution": { "text": "Map data © OpenStreetMap contributors", "url": "https://www.openstreetmap.org/copyright" }
}
```

Today the website shows name, designation, address and directions only; the API returns the
same set (phone, website, diocese and times are withheld until each is confirmed against an
official source; they will appear without a version change when the parishes lane confirms
them). `attribution` is present on every parish that came from OpenStreetMap.

---

## 7. Account endpoints (part 2 — specified, not yet built)

All under `/api/v1`, JSON bodies, `Authorization: Bearer <accessToken>` where marked 🔒.
Tokens are opaque random strings (never JWTs), stored server-side as hashes in a revocable
session table: access token 1 h, refresh token 60 days sliding, rotated on every refresh
(reuse of a spent refresh token revokes the whole device session). Cookies are never read
or set on these routes. Rate limits per token when signed in, per IP otherwise.

| Method + path                           | Body / query                                                                                             | Success                                                                                                                                        | Errors                                                                            |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `POST /auth/register`                   | `{ email, password, firstName, lastName, language, attestation: { platform: "ios"\|"android", token } }` | 201 `{ user, tokens }` + verification email in the member's language                                                                           | 400, 409 `email_taken`, 422 `weak_password` / `placeholder_name`, 429             |
| `POST /auth/login`                      | `{ email, password, device: { name, platform } }`                                                        | 200 `{ user, tokens }`                                                                                                                         | 401 `invalid_credentials` (same for unknown email), 429 (5 / 15 min per IP+email) |
| `POST /auth/refresh`                    | `{ refreshToken }`                                                                                       | 200 `{ tokens }`                                                                                                                               | 401 `invalid_token`                                                               |
| `POST /auth/logout` 🔒                  | —                                                                                                        | 204, this device's session revoked                                                                                                             |                                                                                   |
| `POST /auth/logout-all` 🔒              | —                                                                                                        | 204, every session revoked                                                                                                                     |                                                                                   |
| `POST /auth/forgot-password`            | `{ email }`                                                                                              | 202 always (no enumeration); email link opens the app                                                                                          | 429                                                                               |
| `POST /auth/reset-password`             | `{ token, password }`                                                                                    | 204, all sessions revoked                                                                                                                      | 400/410 `token_expired`, 422                                                      |
| `POST /auth/verify-email`               | `{ token }`                                                                                              | 204                                                                                                                                            | 410                                                                               |
| `GET /me` 🔒                            | —                                                                                                        | `{ user: { id, email, emailVerified, firstName, lastName, language, createdAt } }`                                                             |                                                                                   |
| `PATCH /me` 🔒                          | `{ firstName?, lastName?, language? }`                                                                   | 200 `{ user }`                                                                                                                                 | 422                                                                               |
| `POST /me/password` 🔒                  | `{ currentPassword, newPassword }`                                                                       | 204, other sessions revoked                                                                                                                    | 401, 422                                                                          |
| `POST /me/email` 🔒                     | `{ newEmail, currentPassword }`                                                                          | 202, confirmation sent to the new address                                                                                                      | 401, 409                                                                          |
| `DELETE /me` 🔒                         | `{ currentPassword }`                                                                                    | 204: account, journal, goals, favorites, reminders' server state and Via Fidei support conversations erased at once                            | 401                                                                               |
| `GET /me/sessions` 🔒                   | —                                                                                                        | `{ sessions: [{ id, device, platform, createdAt, lastUsedAt, current }] }`                                                                     |                                                                                   |
| `DELETE /me/sessions/{id}` 🔒           | —                                                                                                        | 204                                                                                                                                            | 404                                                                               |
| `GET /me/favorites` 🔒                  | `?type=&page=`                                                                                           | `{ items: [{ favoriteId, savedAt, item: Summary }], page }` (every §2.1 type; items keyed by id, so they survive slug changes)                 |                                                                                   |
| `PUT /me/favorites/{type}/{slug}` 🔒    | —                                                                                                        | 200 `{ favoriteId, savedAt }` (idempotent)                                                                                                     | 404                                                                               |
| `DELETE /me/favorites/{type}/{slug}` 🔒 | —                                                                                                        | 204 (idempotent)                                                                                                                               |                                                                                   |
| `GET /me/settings` 🔒                   | —                                                                                                        | `{ language, theme: "light"\|"dark"\|"system", audioVoice, audioRate, church, country, diocese, myParish: Summary \| null, reminders: [...] }` |                                                                                   |
| `PATCH /me/settings` 🔒                 | any subset of the above (`myParish` as `{ id }` or null)                                                 | 200 settings                                                                                                                                   | 422                                                                               |
| `GET /api/v1/pray-along` with 🔒        | as §4.11                                                                                                 | voice/rate default to the member's                                                                                                             |                                                                                   |

`tokens` = `{ accessToken, accessTokenExpiresAt, refreshToken, refreshTokenExpiresAt }`.
Store them in the Keychain / Android Keystore only.

---

## 8. Versioning

- Additive changes (new fields, new types, new filters, new sections) happen without notice;
  apps must ignore what they do not know.
- Removing or changing a field's meaning needs `/api/v2`; v1 then keeps working for at least
  12 months after the apps that use it are updated.
- `GET /api/v1/` answers `{ "version": "1.0", "docs": "https://github.com/SRAS2024/viafidei/blob/main/docs/api-v1.md" }`.
