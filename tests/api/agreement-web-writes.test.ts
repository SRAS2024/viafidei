/**
 * The website's member writes that keep faith data wait for the current Agreement, as the
 * app API's do (requireAgreedAuth). Sections 29 and 36 say the explicit consent to keep
 * favorites, journal entries, goals and milestones is given at sign-up or at first
 * acceptance, so a member who skipped the screen must not be able to save them from a
 * content page. Removing them, and the display settings, never wait.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const state = vi.hoisted(() => ({
  required: true,
  fail: false,
}));
const saveItem = vi.hoisted(() => vi.fn().mockResolvedValue({ ok: true }));
const unsaveItem = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const createJournalEntry = vi.hoisted(() => vi.fn().mockResolvedValue({ id: "e1" }));
const createJournalEntryOnce = vi.hoisted(() => vi.fn());
const createMilestone = vi.hoisted(() => vi.fn().mockResolvedValue({ id: "m1" }));
const deleteMilestone = vi.hoisted(() => vi.fn().mockResolvedValue({ ok: true }));
/** Everything that changes a goal, and what deletes one or a step of it. */
const goals = vi.hoisted(() => ({
  createGoal: vi.fn(),
  updateGoal: vi.fn(),
  completeGoal: vi.fn(),
  archiveGoal: vi.fn(),
  restoreGoal: vi.fn(),
  addChecklistItem: vi.fn(),
  updateChecklistItem: vi.fn(),
  reorderChecklist: vi.fn(),
  deleteGoal: vi.fn(),
  deleteChecklistItem: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ requireUser: async () => ({ id: "user-1", email: "a@b.c" }) }));
vi.mock("@/lib/security/rate-limit", () => ({
  rateLimit: async () => ({ ok: true }),
  RATE_POLICIES: {
    savedItem: { windowMs: 60_000, max: 60 },
    userWrite: { windowMs: 60_000, max: 60 },
    goalWrite: { windowMs: 60_000, max: 60 },
    mediaUpload: { windowMs: 60_000, max: 60 },
  },
}));
vi.mock("@/lib/legal/acceptance", () => ({
  agreementStatusFor: async () => {
    if (state.fail) throw new Error("db down");
    return { required: state.required };
  },
}));
vi.mock("@/lib/data/saved", () => ({ saveItem, unsaveItem, listSavedPrayers: vi.fn() }));
vi.mock("@/lib/data/journal", () => ({
  countJournalEntries: vi.fn(),
  listJournalEntries: vi.fn(),
  createJournalEntry,
  createJournalEntryOnce,
}));
vi.mock("@/lib/data/goals", () => ({ ...goals, listGoals: vi.fn(), getGoal: vi.fn() }));
vi.mock("@/lib/data/milestones", () => ({
  createMilestone,
  deleteMilestone,
  listMilestones: vi.fn(),
}));

import { DELETE as unsavePrayer, POST as savePrayer } from "@/app/api/saved/prayers/route";
import { POST as postJournal } from "@/app/api/journal/route";
import { POST as archiveGoal } from "@/app/api/goals/[id]/archive/route";
import {
  DELETE as deleteStep,
  PATCH as patchStep,
} from "@/app/api/goals/[id]/checklist/[itemId]/route";
import { POST as reorderSteps } from "@/app/api/goals/[id]/checklist/reorder/route";
import { POST as postStep } from "@/app/api/goals/[id]/checklist/route";
import { POST as completeGoal } from "@/app/api/goals/[id]/complete/route";
import { POST as restoreGoal } from "@/app/api/goals/[id]/restore/route";
import { DELETE as deleteGoal, PATCH as patchGoal } from "@/app/api/goals/[id]/route";
import { POST as postFromTemplate } from "@/app/api/goals/from-template/route";
import { POST as postGoal } from "@/app/api/goals/route";
import { DELETE as deleteMilestoneRoute } from "@/app/api/milestones/[id]/route";
import { POST as postMilestone } from "@/app/api/milestones/route";

function json(url: string, body: unknown, method = "POST"): NextRequest {
  return new NextRequest(`http://localhost${url}`, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function form(url: string, fields: Record<string, string>, referer?: string): NextRequest {
  return new NextRequest(`http://localhost${url}`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      ...(referer ? { referer } : {}),
    },
    body: new URLSearchParams(fields).toString(),
  });
}

beforeEach(() => {
  state.required = true;
  state.fail = false;
  vi.clearAllMocks();
});

describe("a member who has not accepted the current Agreement", () => {
  it("cannot save a favorite; the answer tells the button where to send them", async () => {
    const res = await savePrayer(json("/api/saved/prayers", { id: "hail-mary" }));
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toMatchObject({
      ok: false,
      error: "agreement_required",
      url: "/agreement/accept",
    });
    expect(saveItem).not.toHaveBeenCalled();
  });

  it("can still remove a favorite", async () => {
    const res = await unsavePrayer(
      new NextRequest("http://localhost/api/saved/prayers?id=hail-mary", { method: "DELETE" }),
    );
    expect(res.status).toBe(200);
    expect(unsaveItem).toHaveBeenCalledWith("prayer", "user-1", "hail-mary");
  });

  it("cannot add a journal entry by fetch", async () => {
    const res = await postJournal(json("/api/journal", { title: "T", body: "B" }));
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toMatchObject({ error: "agreement_required" });
    expect(createJournalEntryOnce).not.toHaveBeenCalled();
  });

  it("is sent to the acceptance screen, and back, by a plain form post", async () => {
    const res = await postJournal(
      form("/api/journal", { title: "T", body: "B" }, "http://localhost/profile/journal?filter=x"),
    );
    expect(res.status).toBe(303);
    const location = new URL(res.headers.get("location") ?? "");
    expect(location.pathname).toBe("/agreement/accept");
    expect(location.searchParams.get("next")).toBe("/profile/journal?filter=x");
    expect(createJournalEntry).not.toHaveBeenCalled();
  });

  it("is sent back to the journal, not another site, when the referer is foreign", async () => {
    const res = await postJournal(
      form("/api/journal", { title: "T", body: "B" }, "https://evil.example/profile"),
    );
    const location = new URL(res.headers.get("location") ?? "");
    expect(location.searchParams.get("next")).toBe("/profile/journal");
  });

  const of = { params: Promise.resolve({ id: "g1", itemId: "s1" }) };
  const at = "/api/goals/g1";

  it("cannot add or change a goal, its steps or a milestone", async () => {
    const answers = await Promise.all([
      postGoal(json("/api/goals", { title: "Pray" })),
      postFromTemplate(json("/api/goals/from-template", { templateSlug: "daily-rosary" })),
      patchGoal(json(at, { title: "Pray" }, "PATCH"), of),
      completeGoal(json(`${at}/complete`, {}), of),
      archiveGoal(json(`${at}/archive`, {}), of),
      restoreGoal(json(`${at}/restore`, {}), of),
      postStep(json(`${at}/checklist`, { label: "Kneel" }), of),
      patchStep(json(`${at}/checklist/s1`, { isCompleted: true }, "PATCH"), of),
      reorderSteps(json(`${at}/checklist/reorder`, { itemIds: ["s1"] }), of),
      postMilestone(json("/api/milestones", { tier: "PERSONAL", slug: "personal-1", title: "A" })),
    ]);
    for (const res of answers) {
      expect(res.status).toBe(403);
      await expect(res.json()).resolves.toMatchObject({
        error: "agreement_required",
        url: "/agreement/accept",
      });
    }
    for (const change of Object.values(goals)) expect(change).not.toHaveBeenCalled();
    expect(createMilestone).not.toHaveBeenCalled();
  });

  it("can still delete a goal, a step and a milestone", async () => {
    goals.deleteGoal.mockResolvedValue({ ok: true });
    goals.deleteChecklistItem.mockResolvedValue({ ok: true });
    for (const remove of [deleteGoal, deleteStep, deleteMilestoneRoute]) {
      const res = await remove(new NextRequest(`http://localhost${at}`, { method: "DELETE" }), of);
      expect(res.status).toBe(200);
    }
    expect(goals.deleteGoal).toHaveBeenCalledWith("user-1", "g1");
    expect(goals.deleteChecklistItem).toHaveBeenCalledWith("user-1", "g1", "s1");
    expect(deleteMilestone).toHaveBeenCalledWith("user-1", "g1");
  });
});

describe("the gate", () => {
  it("lets an accepted member save", async () => {
    state.required = false;
    const res = await savePrayer(json("/api/saved/prayers", { id: "hail-mary" }));
    expect(res.status).toBe(200);
    expect(saveItem).toHaveBeenCalledWith("prayer", "user-1", "hail-mary");
  });

  it("stores nothing when acceptance cannot be read, and says to try again", async () => {
    state.fail = true;
    const res = await savePrayer(json("/api/saved/prayers", { id: "hail-mary" }));
    expect(res.status).toBe(503);
    expect(saveItem).not.toHaveBeenCalled();
    const plain = await postJournal(form("/api/journal", { title: "T", body: "B" }));
    expect(plain.status).toBe(303);
    expect(plain.headers.get("location")).toContain("/profile/journal?error=not_saved");
    expect(createJournalEntry).not.toHaveBeenCalled();
  });
});
