# Parish website check

The owner's requests (2026-12-05):

- The software should keep trying to match a website to each parish by verifying its
  address. When it cannot, the apps show the parish's card.
- The check should be "very efficient and smart", with "multiple ways to check if the
  website is correct".
- It may use Railway's resources, which is why it must be efficient.

The apps and the site show a parish's website only when `"website"` is in the parish's
`verifiedFields` (`src/lib/content-shared/parish-confirmed.ts`). Official directories
confirmed about 700. This check works through the rest of the ~28,600 parishes with a
website on file.

## Where it runs

It runs on the Railway cron service **`parish-website-check`**, declared in
`.railway/railway.ts`. It never runs on the Mac's worker.

| Setting        | Value                                                                                                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Image          | `Dockerfile.parish-check`: one ~0.9 MB esbuild bundle of `scripts/parishes/website-check-cron.ts` plus the Prisma client, nothing else                                                                 |
| Start          | `node --max-old-space-size=192 dist/parish-website-check.mjs`                                                                                                                                          |
| Schedule       | `*/30 * * * *` (UTC), 48 runs a day. Railway skips a run while the previous one is still going                                                                                                         |
| Restart policy | `NEVER`: a job that exits is finished                                                                                                                                                                  |
| Limits         | 0.5 vCPU, 384 MB                                                                                                                                                                                       |
| A run          | At most 300 parishes, 10 minutes and 1,200 requests. At most 30,000 requests a UTC day. It then writes its results and exits. A hard stop ends the process 2 minutes past the budget, whatever happens |
| Priority       | Lowest (`nice 19`) inside its own container. It never shares a process with web requests                                                                                                               |
| Database       | `DATABASE_URL` references the web service's variable. No value is written in the file                                                                                                                  |

**Pause or stop:**

- Short pause: set `PARISH_WEBSITE_CHECK` to `"off"` in `.railway/railway.ts` and apply
  (setting it in the dashboard also works until the next apply). Each run then exits
  before touching the database, so the console's "last run" stops moving.
- Long pause: set `cronSchedule` to `null` and apply. Then no container starts at all.
- To remove it: remove the service and apply.

**One run at a time:** each run takes a lease (`parish-website-match:lease` in
AdminWorkerMemory, one statement). A run that finds the lease held exits at once.

**The day's budget is hard:**

- The request tally is added atomically with every batch of writes.
- A failed read of the tally or the cursor ends the run; it is never read as "nothing spent".

**Tuning:** `PARISH_WEBSITE_CHECK_LIMIT`, `_CONCURRENCY`, `_BUDGET_MS`, `_RUN_REQUESTS`
and `_DAILY_REQUESTS` (in the same file).

## How a website is judged

Code: `src/lib/parish-verification/website-check.ts`, `site-address.ts`, `site-signals.ts`.

For each parish with a website and a numbered street on file, in catalog order
(self-cursoring), skipping anything not yet due:

1. **Never read:**
   - sites that are not a parish's own: directories, Mass-times listings, maps, travel and
     heritage catalogues, social media, SSPX sites (`NOT_A_PARISH_SITE`);
   - addresses without a house number.
2. **Read:** the website on file, then at most three of the same site's contact, visit,
   about, office or Mass-times pages. It stops as soon as it has what it needs. Each page is
   reduced to its facts as it is read and its HTML is dropped.
3. **Required:** a page shows the parish's house number beside its street, with the postal
   code or town nearby, in the visible text or in the page's schema.org JSON-LD.
   - Either order works ("59 Main St.", "ul. Moniuszki 14"). Street types and particles in
     the directory's languages are ignored.
   - "4" on file also matches "4A" on the site, and that is recorded.
   - If the street is the village's own name, the postal code is required.
4. **Plus at least one signal that tells this parish from its neighbours (a strong signal):**
   - the parish's phone number (digits compared);
   - its name in the page title or headings;
   - on a site no other listing shares, a map link, map embed or geo tag within 200 m.

   Weak signals are kept as evidence but never confirm. In the review of 2026-12-05 they
   confirmed a different chapel at a cathedral's address.
   - Its diocese named: every page of a diocese does that.
   - An email at the site's own domain, not a hosting platform's: almost every site has one.

5. **Plus, on a site several listings share** (a diocese's site, a parish family's site),
   **or after a redirect to another site:** the parish's name.
   **On any site:** a page listing more than 4 different postal codes as addresses (a
   diocese's list of parishes) is never taken as one parish's page.
6. **Counts against** (never confirmed):
   - a domain taken over by spam (gambling, pills): `hijacked`;
   - a page saying this parish merged or closed, near its own name: `merged`;
   - a parked or for-sale domain;
   - a builder's placeholder or a server's default page;
   - a deep link that now lands on a shared site's home (a generic page);
   - another house number on our street. It is recorded as `address-differs`, a lead for
     address corrections, only when a strong signal says the site is this parish's.
   - signs the community is not in communion with Rome. The communion lane decides those.

**Evidence**, for every check, in `ParishFieldVerification` (field `website`, method
`address-match`, source kind `parish_site`):

- the URL, the final URL and the page;
- every signal, the negatives and an excerpt;
- the house number as written;
- the page's validators;
- the date.

Sources and dates never enter the payload.

**On a confirmation:**

- the row is snapshotted into `PublishedContentVersion` (reason `parish-website-match`);
- `"website"` joins `verifiedFields` (other confirmed fields stay);
- `version` and `updatedAt` move, so the apps' change feed carries the change.

Nothing is ever removed by this check (the owner's rule: no fix may reduce content without his
yes). The one thing it hides is a website whose site two checks at least a day apart found
taken over, parked or moved away (below), and the website value itself always stays.

**To hide a website the check confirmed (the owner's decision):**

- remove `"website"` from the listing's `verifiedFields`;
- set its ParishFieldVerification row (field `website`, method `address-match`) to verdict
  `withheld`.

The check then never re-checks or re-shows that website, unless the website on file
changes. Removing the field alone is not enough: the check would read it as a lost field
and put it back.

| Situation                                                 | What happens                                                                                                                               | Next check                                                                                    |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| Confirmed                                                 | Website shown                                                                                                                              | 90 days, first as one conditional request (If-None-Match / If-Modified-Since); a 304 keeps it |
| Re-check: site down                                       | Kept confirmed                                                                                                                             | 7 days                                                                                        |
| Re-check: down twice, or address gone                     | Check marked `stale`, website still shown, listed on the Diagnostics page (and logged as review item `PARISH_WEBSITE_NO_LONGER_CONFIRMED`) | 30 days                                                                                       |
| Re-check: taken over, parked or moved away (first time)   | Recorded as a suspicion (`suspect` in the check's value); still confirmed and shown; listed on the Diagnostics page                        | 1 day, read in full (no conditional request)                                                  |
| The same again, at least 24 h after the first             | Hidden (below); check marked `stale`                                                                                                       | 30 days                                                                                       |
| Address matches, nothing else agrees                      | `single-signal`, not shown                                                                                                                 | 120 days                                                                                      |
| Not confirmed: site down, 5xx or 403                      | Recorded                                                                                                                                   | 7 days, doubling up to 120                                                                    |
| Not confirmed: address not on the site                    | Recorded                                                                                                                                   | 120 days                                                                                      |
| Parked, placeholder, generic page                         | Recorded                                                                                                                                   | 120–180 days                                                                                  |
| Not a parish's own site, giving redirect, private address | Recorded                                                                                                                                   | 365 days                                                                                      |
| Spam-taken domain, merged or closed                       | Recorded                                                                                                                                   | 180 days                                                                                      |
| Certificate could not be verified (`tls-error`)           | Recorded. Verification stays on                                                                                                            | 180 days                                                                                      |
| Bot check (anti-DDoS wall)                                | Recorded. Never attempted; the site is left alone for the run                                                                              | 14 days                                                                                       |
| Owner withheld it (verdict `withheld`)                    | Never re-checked or re-shown                                                                                                               | Only if the website changes                                                                   |
| Website or address on file changes                        | —                                                                                                                                          | At once                                                                                       |

A website an official directory confirmed is never re-checked or changed here. The deploy
loader (`scripts/apply-parish-verifications.js`) treats a website this check confirmed as
not official, in three ways:

- an official file's row still applies, and the website stays confirmed beside it;
- the official check replaces this one;
- an official non-communion list may still remove the listing.

The lanes that spare officially confirmed parishes (merges, address research, the
communion check) do not spare it either (`officiallyConfirmedFields`).

## Taken-over websites are hidden, whoever confirmed them

Each run also looks at up to 40 websites confirmed by an official directory (never checked
first, then those found bad once, then the oldest): every 30 days each, after 2 days when
the last check could not tell (`unknown`: the site did not answer, was walled off or showed
a placeholder), and a day after a first bad reading. This is not tied to the catalog cursor,
so a taken-over site is found within days. A site is bad when it:

- now carries spam (a taken-over domain: gambling, pills): `hijacked`;
- is parked or for sale: `parked`;
- now redirects to another site that does not name the parish: `moved-away`.

The same applies when a re-check of an address-match confirmation finds any of these.

**Two bad checks, at least 24 hours apart (the owner's decision for 1.5):**

| What a check finds                                             | What happens                                                                                                    |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Bad, the website shown, no suspicion standing                  | Recorded as a suspicion (health verdict `suspect`, or `suspect` in an address-match check's value). Still shown |
| Bad again, 24 h or more after the first                        | Hidden (below)                                                                                                  |
| Bad again, under 24 h after the first                          | Does not count; the first reading's time is kept                                                                |
| Not readable (`unknown`, or a site down for the address check) | Never hides. A suspicion stays waiting; without one, an official site is looked at again after 2 days, not 30   |
| Healthy, or the parish's address confirmed on the site         | The suspicion is cleared: a later bad reading is a first one again                                              |
| The website on file changed                                    | A fresh start                                                                                                   |
| A week with no second bad reading                              | The suspicion is forgotten (a site that stays silent is not read every day for ever)                            |

A suspect site is read in full: the conditional request for the confirming page is skipped,
since a taken-over site can leave that page unchanged (304) while its home page carries
spam. Diagnostics lists the websites found bad once ("still shown; hidden only if a second
check a day or more later finds the same"), and the cron's JSON line counts them
(`suspected`) beside `suppressed` and `restored`.

**What hiding does:**

- The row is snapshotted (`parish-website-suppressed`), and "website" leaves `verifiedFields`.
- The website value and the official confirmation's record stay as they are.
- The finding goes to ParishFieldVerification (field `websiteHealth`, method `health-check`),
  with when it was first found (`firstFoundAt`) and when it was hidden (`suppressedAt`).
- A review item is logged (`PARISH_WEBSITE_SUPPRESSED`), and Diagnostics lists the hidden
  websites.

**When it comes back:** a later healthy check shows the website again
(`parish-website-restored`). A site that is only down, walled off or a placeholder is
never hidden. A website the owner hid himself is never shown again by this check.

**Websites hidden on one reading before 1.5 are caught up.** From the check's first run
(2026-12-05) to the 1.5 deploy, one bad reading hid a website at once. Such a website's
health record is hidden (`hijacked`, `parked` or `moved-away`) with a `suppressedAt` and no
`firstFoundAt` (every website hidden since 1.5 has one). For 30 days after its hiding it is
due again a day after its last check, on the path that hid it: an official confirmation's
health check takes it first among those due, as it takes a suspicion; the address check
reads it when its round of the catalog reaches it, as it reads a suspicion.

| What the next reading finds                                  | What happens                                                                                             |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Bad again, 24 h or more after the hiding                     | The second bad check the rule asks for: it stays hidden, and `firstFoundAt` records the first. Caught up |
| Healthy, or the parish's address confirmed on the site       | Shown again (`parish-website-restored`, or the address confirmation)                                     |
| Not readable (`unknown`, a site down, the address not found) | Stays hidden, and is read again the next day                                                             |

After those 30 days a website still not settled is read with the others, every 30 days.
Nothing here hides a website that is shown: it can only show more.

Holy Rosary, Baltimore (official website http://holyrosarypl.org/en/, which redirects to
an Indonesian slot-spam page) was hidden at once by a correction data file on 2026-12-05,
before the first health run.

## Safety and politeness

Code: `src/lib/parish-verification/safe-fetch.ts`.

- Only http and https, on ports 80 and 443, with no credentials in the URL. Local host
  names are refused.
- Every resolved address must be public: no loopback, private, link-local, CGNAT,
  multicast, documentation, NAT64 or ULA addresses, and IPv4-mapped forms are checked too.
  The check runs inside the connection's own DNS lookup, so it cannot be raced. DNS answers
  are cached for 5 minutes and still checked on every use.
- Redirects are followed by hand, at most 5, and every hop is re-checked. A hop into a
  giving or payment flow is never followed, and giving links are never read.
- robots.txt is read once per site per run (each run is a fresh process) and checked
  before every request. RFC 9309 rules:
  - our group is used only when it names our product token exactly; otherwise the `*` group;
  - a 4xx robots.txt allows everything;
  - a 5xx or 429 robots.txt blocks everything for this run;
  - an unreachable site is reported as unreachable;
  - a crawl delay of up to 30 s is honoured, and a longer one skips the site.
- Wildcards are matched by a linear scan, never a regular expression: a crafted robots.txt
  cannot stall a run. Rules over 512 characters are ignored, at most 500 rules are kept,
  and paths are cut at 2,048 characters.
- Pacing: at most one request a second per host name and per server address (many parish
  domains share one server), at most two at once per server. Never two parishes on one
  host at once; eight sites are read at a time.
- A 429, or a 503 with Retry-After, leaves the site alone for the rest of the run. A host
  that fails twice is also left alone for the run.
- The run's deadline and request budget are enforced inside the fetcher: past either, no
  request starts and no pacing wait runs on, so a run winds down by itself well before
  the hard stop.
- Connections are kept alive per host.
- Answers compressed with gzip, deflate or br are inflated as they stream. At most 3 MB
  of inflated bytes are read, so a compression bomb stops there.
- Style blocks, comments and scripts other than JSON-LD are dropped before the 512 KB
  page cap, so a site-builder page heavy with styles still yields its text.
- Limits: 5 s to connect, 10 s per request. HTML only: the Content-Type is checked before
  the body is read. The charset is decoded.
- Every page scan is linear or bounded: no pattern spans the page, and headings, links
  and email addresses are found with bounded windows. A hostile 512 KB page is read in
  milliseconds; the tests hold this.
- User agent: `Mozilla/5.0 (compatible; ViaFideiParishCheck/1.0; +https://etviafidei.com)`.
  It is never disguised as a browser.
- No headless browser, ML or GPU. Sites built entirely in the browser are counted as
  `needs-browser` and left unconfirmed.
- Writes: a confirmation is one short transaction (bounded lock and statement time). Every
  other check is written in batches of 25 rows per statement.

## Progress

**Admin → Diagnostics → Parish websites** shows:

- websites shown;
- websites confirmed by address and by official directories;
- parishes with a website on file;
- parishes checked so far, and in the last day;
- websites newly confirmed this week;
- stale confirmations;
- the last run: when, counts, errors with the last error, duration, CPU time, peak memory,
  and requests today;
- whether the check is paused;
- why websites are not confirmed yet;
- the stale list and the most recent confirmations.

The stale list is where the owner decides on confirmations that no longer hold. The review
item is a record only: the worker's autonomous review sweep closes it without action, which
is what it means (the website stays).

## Measurements (2026-12-05)

These are dry runs of the bundled job against production: the database session was forced
read-only and nothing was written. Each started at a different point of the catalog.
CPU time and peak memory are from `/usr/bin/time -l` on the Mac. Linux's resident memory is
similar or lower.

| Sample (200 parishes)                    | Sites at once | Wall time | CPU time | Peak memory | Requests | Requests per hour | Confirmed | Errors |
| ---------------------------------------- | ------------- | --------- | -------- | ----------- | -------- | ----------------- | --------- | ------ |
| Catalog start                            | 4             | 54 s      | 1.9 s    | 129 MB      | 229      | 15,300            | 34        | 0      |
| 35% point                                | 4             | 427 s     | 3.4 s    | 133 MB      | 384      | 3,200             | 28        | 0      |
| 70% point                                | 4             | 122 s     | 2.6 s    | 127 MB      | 348      | 10,200            | 29        | 0      |
| 50% point, final code (shipped settings) | 8             | 74 s      | 4.4 s    | 161 MB      | 445      | 21,600            | 21        | 0      |

- **CPU use is tiny:** 10–22 ms per parish. A run is spent waiting on sites, and on the
  one-request-a-second pacing for hosts that hold many parishes (a diocese's site).
- **Memory peaks at 130–170 MB** (Node, the Prisma query engine and at most a few 512 KB
  pages per site). The 384 MB limit and a 192 MB heap leave ample room.
- **Accuracy:** 112 of 800 sampled parishes were confirmed (14%). The 78 confirmations from
  the three later samples were checked by hand, and every one was the parish's own site,
  with one exception: a Polish Mass-times directory, now on the never-read list. The first
  sample wrote no per-parish report. Most confirmations carry two or three signals besides
  the address. 5 sites matched on the address alone and were not confirmed.
- **Not confirmed, but not wrong:**
  - addresses without a house number (30–60%);
  - directory or social-media links;
  - sites that refuse automated readers (403, bot checks);
  - sites giving another address than the one on file (`address-differs`: 43 of 800, a lead
    for address corrections).
- **Measuring runs found two faults, fixed before shipping:**
  - stopping a compressed page at the byte cap crashed the process (unhandled stream error);
  - a diocese's anti-bot wall was read as "address not on the site". It is now a
    `bot-challenge`, retried in two weeks, and the rest of that site's parishes are left
    alone for the run.

### After the review fixes (same 50% point, shipped settings)

| Sample (200 parishes)       | Sites at once | Wall time | CPU time | Peak memory | Requests | Confirmed | Errors |
| --------------------------- | ------------- | --------- | -------- | ----------- | -------- | --------- | ------ |
| 50% point, after the review | 8             | 93 s      | 2.6 s    | 151–159 MB  | 457      | 24        | 0      |

- All 24 confirmations were checked by hand: every one is the parish's own site, and every
  one has a strong signal (phone, name in the headings or a map pin within 200 m). None
  confirmed on the diocese or an email alone.
- `address-differs` (15) is now listed only when the site is plainly the parish's. These
  are leads for address corrections, which need a second source under the street rules.
- One multi-church parish site that lists every church's address is now refused as a
  list page (it was confirmed before). This is the cost of refusing diocese lists on every
  site, accepted for safety.

### Expected time and cost on Railway

- **Coverage.** About 28,600 parishes have a website on file. A run takes up to 300 that are
  due: 48 runs a day, about 14,000 parishes. The 30,000-request daily cap (about 2.2 requests
  per parish) is the real bound. **The first full sweep takes about 2–2½ days.** After
  that, nothing is due for 90–365 days, except sites that were down, so most runs find
  little to do and exit within seconds.
- **Cost.** Assuming Railway's published usage prices of $20 per vCPU-month and $10 per
  GB-month (billed by actual use, not by the limit):
  - a busy run (300 parishes, at most 10 minutes, about 0.17 GB) costs at most about 0.04¢
    in memory and under 0.01¢ in CPU;
  - 48 busy runs a day is at most about $0.02 a day, **about $0.65 a month during the first
    sweep at the very worst**, and nearer $0.20 at the measured run lengths;
  - in steady state, short runs bring it to a few cents a month;
  - network traffic is small: pages are compressed and capped at 512 KB, and a 304 re-check
    carries no body.

  Check these against the current Railway price sheet before relying on them.
