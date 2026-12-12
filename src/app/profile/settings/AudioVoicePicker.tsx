"use client";

import { useId, useState } from "react";

import { isLoggedOut, LoggedOut } from "@/components/profile/logged-out";
import type { LoggedOutLabels } from "@/components/profile/logged-out-labels";
import { type Voice } from "@/lib/pray-along/voice-choice";

type Props = {
  initialVoice: Voice;
  labels: LoggedOutLabels & {
    heading: string;
    female: string;
    male: string;
    saved: string;
    failed: string;
  };
};

/**
 * The voice that prays along with a member: two buttons, the chosen one pressed,
 * like the light / dark choice above it. The choice is saved to the profile at once,
 * and the next press of any megaphone uses it; the outcome is said in a status region.
 */
export function AudioVoicePicker({ initialVoice, labels }: Props) {
  const [voice, setVoice] = useState<Voice>(initialVoice);
  const [outcome, setOutcome] = useState<"saved" | "failed" | "logged_out" | null>(null);
  const headingId = useId();

  async function choose(next: Voice) {
    const previous = voice;
    const refused = (why: "failed" | "logged_out") => {
      setVoice(previous);
      setOutcome(why);
    };
    setVoice(next);
    setOutcome(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audioVoice: next }),
      });
      if (res.ok) setOutcome("saved");
      else refused(isLoggedOut(res) ? "logged_out" : "failed");
    } catch {
      refused("failed");
    }
  }

  return (
    <div>
      <p id={headingId} className="vf-label">
        {labels.heading}
      </p>
      <div role="group" aria-labelledby={headingId} className="flex flex-wrap gap-2">
        <button
          type="button"
          className="vf-btn vf-btn-ghost"
          aria-pressed={voice === "female"}
          onClick={() => void choose("female")}
        >
          {labels.female}
        </button>
        <button
          type="button"
          className="vf-btn vf-btn-ghost"
          aria-pressed={voice === "male"}
          onClick={() => void choose("male")}
        >
          {labels.male}
        </button>
      </div>
      <p role="status" className="vf-fineprint mt-1.5">
        {outcome === "logged_out" ? (
          <LoggedOut labels={labels} />
        ) : outcome === "failed" ? (
          labels.failed
        ) : outcome === "saved" ? (
          labels.saved
        ) : null}
      </p>
    </div>
  );
}
