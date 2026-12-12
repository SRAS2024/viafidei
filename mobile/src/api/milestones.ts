import { milestoneFrom, type Milestone, type MilestoneTier } from "@/milestones/model";
import { getApiClient } from "./index";
import { ApiError, isAgreementHold } from "./errors";
import type { ApiClient } from "./client";

/** Far more than anyone records: a page count that is not true never keeps the app asking. */
const MAX_PAGES = 50;

/**
 * The member's milestones (docs/api-v1.md §7.12): the same ones the website keeps. Bearer calls,
 * never cached by the client (the app keeps its own copy, src/store/milestones.ts, and clears it
 * when the account goes). Every write can be sent twice without harm: recording answers with the
 * milestone that is already there, and removing one that is gone answers the same.
 */
export class MilestonesApi {
  constructor(private readonly client: Pick<ApiClient, "send">) {}

  /**
   * Every milestone, in the server's order: pages of 100 (the most it gives), up to the page
   * count its envelope gives.
   */
  async list(): Promise<Milestone[]> {
    const all: Milestone[] = [];
    for (let page = 1, count = 1; page <= Math.min(count, MAX_PAGES); page++) {
      const res = await this.client.send<{ items?: unknown; page?: { count?: number } }>(
        "GET",
        `/me/milestones?page=${page}&pageSize=100`,
        undefined,
        { auth: true },
      );
      // Not the list: the phone's copy must not be emptied by it.
      if (!Array.isArray(res?.items)) throw new ApiError("server_error", 500);
      all.push(...(res.items as unknown[]).flatMap((x) => milestoneFrom(x) ?? []));
      count = res.page?.count ?? 1;
    }
    return all;
  }

  /** Records one of the website's presets, named by its slug: the server gives it its title. */
  async recordPreset(tier: Exclude<MilestoneTier, "personal">, slug: string): Promise<Milestone> {
    return this.record({ tier, slug });
  }

  /** Records a personal milestone under the slug the app made for it. */
  async recordPersonal(
    slug: string,
    words: Pick<Milestone, "title" | "description">,
  ): Promise<Milestone> {
    return this.record({
      tier: "personal",
      slug,
      title: words.title,
      ...(words.description ? { description: words.description } : {}),
    });
  }

  /** One that is already gone answers the same (204). */
  async remove(id: string): Promise<void> {
    await this.client.send("DELETE", `/me/milestones/${encodeURIComponent(id)}`, undefined, {
      auth: true,
    });
  }

  private async record(body: unknown): Promise<Milestone> {
    const res = await this.client.send<{ milestone?: unknown }>("POST", "/me/milestones", body, {
      auth: true,
    });
    const milestone = milestoneFrom(res?.milestone);
    if (!milestone) throw new ApiError("server_error", 500);
    return milestone;
  }
}

let api: MilestonesApi | null = null;

export function getMilestonesApi(): MilestonesApi {
  api ??= new MilestonesApi(getApiClient());
  return api;
}

/** Why a milestones call did not work, in the few ways the pages tell apart. */
export type MilestoneFailure =
  /** No answer came: no internet, or an answer lost on the way (the server may have done it). */
  | "offline"
  /** The server has no milestones for the app yet (an older one). */
  | "unavailable"
  | "rate_limited"
  | "invalid"
  /** The current Terms & Conditions are waiting to be accepted. */
  | "agreement"
  | "server";

/** Pure and tested: the failure as the pages say it. */
export function milestoneFailure(e: unknown): MilestoneFailure {
  if (!(e instanceof ApiError)) return "server";
  if (e.code === "offline") return "offline";
  switch (e.status) {
    case 404:
      // Removing one that is gone is no failure, so only the addresses themselves can be missing.
      return "unavailable";
    case 429:
      return "rate_limited";
    case 400:
    case 413:
      return "invalid";
    case 403:
      return isAgreementHold(e) ? "agreement" : "server";
    default:
      return "server";
  }
}
