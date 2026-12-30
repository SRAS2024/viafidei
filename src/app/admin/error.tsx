"use client";

import { useEffect, useRef } from "react";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    console.error("[admin-error-boundary]", { digest: error.digest, message: error.message });
    // The page the admin asked for is gone from the screen, so the focus goes to what replaced it.
    heading.current?.focus();
  }, [error]);

  return (
    <div className="admin__page">
      <div className="admin__page-head">
        <h1 className="admin__title" ref={heading} tabIndex={-1}>
          This page did not load
        </h1>
      </div>
      <p>Something went wrong while loading it. Nothing was changed.</p>
      {error.digest ? <p className="small">Reference: {error.digest}</p> : null}
      <div className="admin__actions">
        <button type="button" onClick={reset} className="btn">
          Try again
        </button>
        {/* A full load on purpose: the console starts afresh after an error. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/admin" className="btn btn--quiet">
          Dashboard
        </a>
      </div>
    </div>
  );
}
