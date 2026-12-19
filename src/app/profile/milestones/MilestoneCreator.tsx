"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { visibleText } from "@/lib/content-shared/plain-text";
import { UNOFFERED_PRESETS } from "@/lib/data/milestone-presets";
import { fill } from "@/lib/i18n/fill";
import { colon } from "@/lib/i18n/typography";
import { GOAL_DESCRIPTION_MAX, GOAL_TITLE_MAX } from "../goals/limits";
import type { Notice } from "../LandingNotice";
import { ChangeAlert, sendChange, useAttemptId, type ChangeProblem } from "../member-change";
import { stillAt } from "../still-at";
import { allFit, useLimit } from "../useLimit";
import type { MilestoneLabels, NamedPreset } from "./labels";

export type Tier = "SACRAMENT" | "SPIRITUAL" | "PERSONAL";

type Props = {
  /** Which kind of milestone this control records. */
  tier: Tier;
  /** That kind's name, for the group of presets. */
  heading: string;
  /**
   * What can be recorded with one press. Personal milestones have none, and a form. A preset
   * no longer offered (the one Holy Orders of before its three orders) gets no chip.
   */
  presets: NamedPreset[];
  existingSlugs: string[];
  labels: MilestoneLabels;
  /** Shows a notice, or with null takes away the one there is. */
  onNotice: (notice: Notice | null) => void;
};

export function MilestoneCreator({
  tier,
  heading,
  presets,
  existingSlugs,
  labels,
  onNotice,
}: Props) {
  const [customOpen, setCustomOpen] = useState(false);
  const [customTitle, setCustomTitle] = useState("");
  const [customDesc, setCustomDesc] = useState("");
  /** What the form would send, and what it would send by the time an answer comes. */
  const words = JSON.stringify([visibleText(customTitle), visibleText(customDesc) || null]);
  const latestWords = useRef(words);
  latestWords.current = words;
  /** The slugs on their way: each chip waits only for its own. */
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set());
  const [problem, setProblem] = useState<ChangeProblem | null>(null);
  const router = useRouter();
  const addRef = useRef<HTMLButtonElement>(null);
  const titleLimit = useLimit<HTMLInputElement>(customTitle, GOAL_TITLE_MAX, labels.change);
  const titleRef = titleLimit.ref;
  const descLimit = useLimit<HTMLTextAreaElement>(customDesc, GOAL_DESCRIPTION_MAX, labels.change);
  const formRef = useRef<HTMLFormElement>(null);
  const refocusAdd = useRef(false);
  const attempt = useAttemptId();

  useEffect(() => {
    if (customOpen) {
      titleRef.current?.focus();
    } else if (refocusAdd.current) {
      refocusAdd.current = false;
      addRef.current?.focus();
    }
  }, [customOpen, titleRef]);

  /** Whether the milestone is recorded, by this press or before it. */
  async function record(milestone: {
    slug: string;
    title: string;
    description?: string | null;
  }): Promise<boolean> {
    setProblem(null);
    onNotice(null);
    setSaving((slugs) => new Set(slugs).add(milestone.slug));
    const { failure } = await sendChange("/api/milestones", "POST", { tier, ...milestone });
    setSaving((slugs) => new Set([...slugs].filter((slug) => slug !== milestone.slug)));
    // A conflict is this milestone, recorded already: by an earlier try whose answer was
    // lost, in the app or in another window.
    if (failure && failure !== "conflict") {
      // A chip is one press; a personal milestone's words stay in their form.
      setProblem({ failure, message: labels.saveFailed, typed: tier === "PERSONAL" });
      return false;
    }
    router.refresh();
    return true;
  }

  async function recordPreset({ slug, title, name }: NamedPreset) {
    if (!(await record({ slug, title }))) return;
    // The chip stays, and focus on it: the new row appears out of the reader's way.
    onNotice({ text: fill(labels.recorded, { name }), focus: false });
  }

  async function saveCustom() {
    const title = visibleText(customTitle);
    if (!title || saving.size > 0) return;
    setProblem(null);
    if (!allFit(titleLimit, descLimit)) return;
    const description = visibleText(customDesc) || null;
    const id = attempt.idFor(words);
    if (!(await record({ slug: `personal-${id}`, title, description }))) return;
    attempt.done();
    // What has been typed since is for another milestone, and stays. Otherwise the form
    // goes, and its Save button with it.
    const done = latestWords.current === words;
    onNotice({
      text: fill(labels.recorded, { name: title }),
      focus: done && stillAt(formRef.current),
    });
    if (!done) return;
    setCustomTitle("");
    setCustomDesc("");
    setCustomOpen(false);
  }

  const alert = (className: string) => (
    <ChangeAlert
      problem={problem}
      labels={labels.change}
      next="/profile/milestones"
      className={className}
    />
  );

  if (tier !== "PERSONAL") {
    const sep = colon(labels.change.locale);
    return (
      <>
        <div role="group" aria-label={`${labels.record}${sep}${heading}`} className="vf-chip-row">
          {presets
            .filter((preset) => !UNOFFERED_PRESETS.has(preset.slug))
            .map((preset) => {
              const recorded = existingSlugs.includes(preset.slug);
              const busy = saving.has(preset.slug);
              // Not `disabled`: focus would fall off a chip the moment it records.
              return (
                <button
                  key={preset.slug}
                  type="button"
                  aria-disabled={recorded || busy}
                  aria-busy={busy}
                  aria-label={
                    recorded ? `${preset.name}${sep}${labels.alreadyRecorded}` : undefined
                  }
                  onClick={() => {
                    if (!recorded && !busy) void recordPreset(preset);
                  }}
                  className={`vf-chip ${recorded ? "vf-filter-active" : ""}`}
                >
                  {recorded ? <span aria-hidden="true">✓</span> : null}
                  <span>{preset.name}</span>
                </button>
              );
            })}
        </div>
        {alert("mt-3")}
      </>
    );
  }

  return customOpen ? (
    <form
      ref={formRef}
      className="vf-panel vf-form"
      onSubmit={(e) => {
        e.preventDefault();
        void saveCustom();
      }}
    >
      <div>
        <label className="vf-label" htmlFor="custom-title">
          {labels.customTitle}
        </label>
        <input
          ref={titleRef}
          id="custom-title"
          className="vf-input"
          required
          value={customTitle}
          onChange={(e) => setCustomTitle(e.target.value)}
          {...titleLimit.aria}
        />
        {titleLimit.problem}
      </div>
      <div>
        <label className="vf-label" htmlFor="custom-desc">
          {labels.customDesc}
        </label>
        <textarea
          ref={descLimit.ref}
          id="custom-desc"
          rows={2}
          className="vf-input"
          value={customDesc}
          onChange={(e) => setCustomDesc(e.target.value)}
          {...descLimit.aria}
        />
        {descLimit.problem}
      </div>
      {alert("")}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          className="vf-btn vf-btn-primary"
          disabled={!visibleText(customTitle)}
          aria-disabled={saving.size > 0}
          aria-busy={saving.size > 0}
        >
          {labels.save}
        </button>
        <button
          type="button"
          className="vf-btn vf-btn-ghost"
          onClick={() => {
            refocusAdd.current = true;
            setCustomOpen(false);
            setCustomTitle("");
            setCustomDesc("");
            setProblem(null);
          }}
        >
          {labels.cancel}
        </button>
      </div>
    </form>
  ) : (
    <button
      ref={addRef}
      type="button"
      className="vf-btn vf-btn-ghost"
      onClick={() => {
        setProblem(null);
        setCustomOpen(true);
      }}
    >
      <span aria-hidden="true">+</span> {labels.addCustom}
    </button>
  );
}
