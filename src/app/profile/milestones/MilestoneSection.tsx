"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { fill } from "@/lib/i18n/fill";
import { LandingNotice } from "../LandingNotice";
import { useLastRead } from "../useLastRead";
import type { MilestoneLabels, NamedPreset } from "./labels";
import { MilestoneCreator, type Tier } from "./MilestoneCreator";
import { MilestoneDeleteButton } from "./MilestoneDeleteButton";

export type MilestoneView = {
  id: string;
  slug: string;
  /** Its name in the reader's language, or the title the member gave it. */
  name: string;
  description: string | null;
};

/** One kind of milestone: what can be recorded, then what has been. */
export function MilestoneSection({
  tier,
  heading,
  presets,
  read,
  labels,
}: {
  tier: Tier;
  heading: string;
  presets: NamedPreset[];
  /** The member's own, or null when they could not be read, which the page says. */
  read: MilestoneView[] | null;
  labels: MilestoneLabels;
}) {
  const last = useLastRead(read);
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [notice, setNotice] = useState<{ text: string } | null>(null);
  const router = useRouter();
  const milestones = last?.filter((m) => !removed.has(m.id)) ?? [];

  return (
    <section>
      <h2 className="vf-subhead">{heading}</h2>
      <MilestoneCreator
        tier={tier}
        heading={heading}
        presets={presets}
        existingSlugs={milestones.map((m) => m.slug)}
        labels={labels}
        onNotice={(text) => setNotice(text === null ? null : { text })}
      />
      <LandingNotice notice={notice} className="mt-3" />
      {milestones.length > 0 ? (
        <ul className="vf-rows vf-card mt-3">
          {milestones.map((m) => (
            <li key={m.id} className="vf-row">
              <div className="vf-row-body">
                <p className="vf-row-title">{m.name}</p>
                {m.description ? <p className="vf-panel-text">{m.description}</p> : null}
              </div>
              <MilestoneDeleteButton
                milestoneId={m.id}
                milestoneTitle={m.name}
                labels={labels}
                onRemoved={() => {
                  setRemoved((ids) => new Set(ids).add(m.id));
                  setNotice({ text: fill(labels.removed, { name: m.name }) });
                  router.refresh();
                }}
              />
            </li>
          ))}
        </ul>
      ) : last ? (
        <p className="vf-fineprint mt-3">{labels.none}</p>
      ) : null}
    </section>
  );
}
