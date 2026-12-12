"use client";

import { useEffect } from "react";
import Link from "next/link";

import { useErrorPageLabels } from "@/components/layout/ErrorPageLabels";
import { PageHero } from "@/components/ui/PageHero";
import { fill } from "@/lib/i18n/fill";

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const labels = useErrorPageLabels();
  useEffect(() => {
    // Structured log so the line shape matches the server-side logger and
    // log aggregators can pick out kind/route/digest without a regex.
    console.error(
      JSON.stringify({
        level: "error",
        msg: "page.render_failed",
        kind: "client_boundary",
        digest: error.digest,
        route: typeof window !== "undefined" ? window.location.pathname : undefined,
        error: error.message,
      }),
    );
  }, [error]);

  return (
    <div className="vf-message">
      <PageHero title={labels.title} subtitle={labels.body} />
      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" onClick={reset} className="vf-btn vf-btn-primary">
          {labels.tryAgain}
        </button>
        <Link href="/" className="vf-btn vf-btn-ghost">
          {labels.home}
        </Link>
      </div>
      {error.digest ? (
        <p className="vf-fineprint mt-4">{fill(labels.reference, { code: error.digest })}</p>
      ) : null}
    </div>
  );
}
