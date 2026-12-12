"use client";

import { useEffect } from "react";

import { fill } from "@/lib/i18n/fill";

import { useErrorPageLabels } from "./ErrorPageLabels";

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

/**
 * What a section shows when its page could not be made. The menu is still above it, so it
 * says that, and offers another try.
 */
export function RouteError({ error, reset }: Props) {
  const labels = useErrorPageLabels();
  useEffect(() => {
    console.error("[route-error]", { digest: error.digest, message: error.message });
  }, [error]);

  return (
    <div className="mx-auto max-w-xl px-2 py-12 text-center">
      <h1 className="vf-section-title text-ink">{labels.title}</h1>
      <p className="vf-section-lede">{labels.body}</p>
      {error.digest ? (
        <p className="vf-fineprint mt-2">{fill(labels.reference, { code: error.digest })}</p>
      ) : null}
      <div className="mt-6 flex justify-center gap-3">
        <button type="button" onClick={reset} className="vf-btn vf-btn-primary">
          {labels.tryAgain}
        </button>
      </div>
    </div>
  );
}
