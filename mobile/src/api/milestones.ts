import { milestoneFrom, type Milestone, type MilestoneTier } from "@/milestones/model";
import { allPages } from "./allPages";
import { getApiClient } from "./index";
import { ApiError, failureOf, type CallFailure } from "./errors";
import type { ApiClient } from "./client";

/**
 * The member's milestones (docs/api-v1.md §7.12): the same ones the website keeps. Bearer calls,
 * never cached by the client (the app keeps its own copy, src/store/milestones.ts, and clears it
 * when the account goes). Every write can be sent twice without harm: recording answers with the
 * milestone that is already there, and removing one that is gone answers the same.
 */
export class MilestonesApi {
  constructor(private readonly client: Pick<ApiClient, "send">) {}

  /** Every milestone, in the server's order. */
  async list(): Promise<Milestone[]> {
    return (await allPages(this.client, "/me/milestones")).flatMap((x) => milestoneFrom(x) ?? []);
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

/** Why a milestones call did not work. */
export type MilestoneFailure = Exclude<CallFailure, "missing">;

/**
 * Pure and tested: the failure as the pages say it. Removing one that is gone is no failure, so
 * a 404 always means that the server has no milestones yet.
 */
export function milestoneFailure(e: unknown): MilestoneFailure {
  return failureOf(e, "unavailable");
}
