"use client";

import { useEffect, useRef, useState } from "react";
type Option = { value: string; label: string };
type Group = { label: string; options: Option[] };

type Props = {
  initialRite: string;
  /** Every Church, grouped by tradition. */
  groups: Group[];
  /** The menu's name; the section's heading already says it to the eye. */
  label: string;
  /** Said and shown once a choice has been kept. */
  savedLabel: string;
};

const RITE_COOKIE_NAME = "vf_rite";

function persistRiteCookie(rite: string) {
  if (typeof document === "undefined") return;
  const oneYear = 60 * 60 * 24 * 365;
  document.cookie = `${RITE_COOKIE_NAME}=${rite}; Path=/; Max-Age=${oneYear}; SameSite=Lax`;
}

export function RitePicker({ initialRite, groups, label, savedLabel }: Props) {
  const [rite, setRite] = useState<string>(initialRite);
  const [saved, setSaved] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const onChange = (next: string) => {
    setRite(next);
    persistRiteCookie(next);
    // Settings is for members: the Church also goes to the account, so it follows them.
    void fetch("/api/profile", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ church: next }),
    }).catch(() => {});
    setSaved(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setSaved(false), 1800);
  };

  return (
    <div>
      <label htmlFor="rite" className="sr-only">
        {label}
      </label>
      <select
        id="rite"
        className="vf-input"
        value={rite}
        onChange={(e) => onChange(e.target.value)}
      >
        {groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      {/* Always on the page, so the word is announced when it appears. The mark and the word
          sit side by side rather than in one line of text: Safari's accessibility tree loses
          the rest of a line that begins with something hidden from it, here the word itself. */}
      <p
        role="status"
        aria-live="polite"
        className="vf-fineprint mt-1.5 flex min-h-[1.375rem] gap-1"
      >
        {saved ? (
          <>
            <span aria-hidden="true">✓</span>
            <span>{savedLabel}</span>
          </>
        ) : null}
      </p>
    </div>
  );
}
