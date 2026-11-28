-- @idempotent-recoverable
--
-- Blessed Trinity Catholic Church, Jacksonville (Diocese of St. Augustine), at the address
-- the parish and its diocese give.
--
-- WHY: the parish was live as "Oregan Lane, Jacksonville, Florida 33216": the bulk import of
-- 2026-10-31 took a 2009 USGS point with no address of its own (OpenStreetMap node 358755512)
-- and stored the street and postcode Nominatim computes for it, a service lane and a postcode
-- that is not Jacksonville's. The parish's own site (https://btccjax.org) and the Diocese of
-- St. Augustine (https://dosafl.com/parish/blessed-trinity-catholic-church/), both read on
-- 2026-11-28, give 10472 Beach Boulevard, Jacksonville, FL 32246, telephone (904) 641-1414;
-- the parish gives office@btccjax.org and names its diocese. Those values are stored here,
-- with the parish's website and diocese and both pages as citations. Its coordinates stay:
-- they are on the church building (OpenStreetMap way 429919351, building=church, on the
-- parish grounds by Beach Boulevard); the address point of 10472 Beach Boulevard is 240 m
-- south, by the school. The address research is marked complete at rooftop precision, and
-- the subtitle names the diocese as the application now writes it (content-subtitle.ts),
-- so the hygiene sweep finds nothing to change. The page is laid out as before; only the
-- address it shows is corrected.
--
-- The worker's lanes keep these values: src/lib/admin-worker/parish-verified.ts holds the
-- same ones, every protected update puts them back, the monthly refresh never replaces them
-- from a scrape, and the dedup, research and website lanes never unpublish the row. A test
-- keeps the migration and that file equal. The address key is the one the application
-- computes for the corrected address (src/lib/admin-worker/parish-address.ts).
--
-- The freshness marker of the changed row is cleared (the next update through the
-- application stamps it again), and the search vector follows by its trigger.
--
-- Deploy safety: one targeted update, no schema change. Safe to run again: the row changes
-- only while it still holds exactly the computed street and postcode.
SET LOCAL lock_timeout = '5s';

UPDATE "PublishedContent" AS content
SET "payload" = (
      CASE
        WHEN jsonb_typeof(content."payload" #> '{_meta,addressResearch}') = 'object'
          THEN jsonb_set(
            content."payload",
            '{_meta,addressResearch}',
            (content."payload" #> '{_meta,addressResearch}')
              || '{"status": "complete", "missing": [], "precision": "rooftop"}'::jsonb
          )
        ELSE content."payload"
      END
    )
      || '{"address": "10472 Beach Boulevard", "city": "Jacksonville", "state": "Florida", "postalCode": "32246", "country": "United States", "countryCode": "US", "phone": "(904) 641-1414", "email": "office@btccjax.org", "website": "https://btccjax.org", "diocese": "Diocese of St. Augustine", "designation": "parish", "latitude": 30.28597796362, "longitude": -81.54194211731, "addressKey": "10472 beach blvd 32246 florida"}'::jsonb
      || jsonb_build_object(
        'citations',
        COALESCE(content."payload"->'citations', '[]'::jsonb)
          || (
            SELECT COALESCE(jsonb_agg(official), '[]'::jsonb)
            FROM jsonb_array_elements('["https://btccjax.org", "https://dosafl.com/parish/blessed-trinity-catholic-church/"]'::jsonb) AS official
            WHERE NOT COALESCE(content."payload"->'citations', '[]'::jsonb) @> jsonb_build_array(official)
          )
      ),
    "subtitle" = CASE
      WHEN content."subtitle" = 'Parish · Jacksonville, Florida, United States'
        THEN 'Parish · Jacksonville, Florida, United States · Diocese of St. Augustine'
      ELSE content."subtitle"
    END,
    "addressKey" = '10472 beach blvd 32246 florida',
    "latitude" = 30.28597796362,
    "longitude" = -81.54194211731,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."slug" = 'blessed-trinity-catholic-church-jacksonville'
  AND content."title" = 'Blessed Trinity Catholic Church'
  AND content."payload"->>'address' = 'Oregan Lane'
  AND content."payload"->>'postalCode' = '33216';
