/**
 * The API's item types (docs/api-v1.md §2.1) and the content types behind them,
 * and the canonical public URL of an item: the link an app shares.
 */
import type { ChecklistContentType } from "@prisma/client";

import { publicRouteFor } from "@/lib/admin-worker/public-routes";
import { PRIMARY_CANONICAL_ORIGIN } from "@/lib/security/request";

export const API_TYPES = [
  "prayer",
  "saint",
  "marian-title",
  "apparition",
  "pope",
  "doctor",
  "novena",
  "devotion",
  "guide",
  "sacrament",
  "spiritual-practice",
  "church-document",
  "liturgical",
  "rite",
  "parish",
] as const;

export type ApiType = (typeof API_TYPES)[number];

const TO_CONTENT: Record<ApiType, ChecklistContentType> = {
  prayer: "PRAYER",
  saint: "SAINT",
  "marian-title": "MARIAN_TITLE",
  apparition: "APPARITION",
  pope: "POPE",
  doctor: "DOCTOR",
  novena: "NOVENA",
  devotion: "DEVOTION",
  guide: "GUIDE",
  sacrament: "SACRAMENT",
  "spiritual-practice": "SPIRITUAL_PRACTICE",
  "church-document": "CHURCH_DOCUMENT",
  liturgical: "LITURGICAL",
  rite: "RITE",
  parish: "PARISH",
};

const FROM_CONTENT = Object.fromEntries(
  Object.entries(TO_CONTENT).map(([api, content]) => [content, api]),
) as Record<ChecklistContentType, ApiType>;

export function isApiType(value: unknown): value is ApiType {
  return typeof value === "string" && (API_TYPES as readonly string[]).includes(value);
}

export function contentTypeOf(type: ApiType): ChecklistContentType {
  return TO_CONTENT[type];
}

export function apiTypeOf(contentType: ChecklistContentType): ApiType {
  return FROM_CONTENT[contentType];
}

/** The site's public origin, never the server's internal bind address. */
export const PUBLIC_ORIGIN = PRIMARY_CANONICAL_ORIGIN;

/** An absolute URL on the public site for a site path. */
export function absoluteUrl(path: string): string {
  return new URL(path, PUBLIC_ORIGIN).toString();
}

/** The canonical public page of an item: what Share sends and universal links open. */
export function itemUrl(contentType: ChecklistContentType, slug: string): string {
  return absoluteUrl(publicRouteFor(contentType, slug).slugPath);
}
