"use client";

import { createContext, useContext, type ReactNode } from "react";

/** The words of the page shown in place of one that failed, in the reader's language. */
export type ErrorPageLabels = {
  title: string;
  body: string;
  tryAgain: string;
  home: string;
  /** Holds {code}, what the server's log has for this failure. */
  reference: string;
};

const ErrorPageLabelsContext = createContext<ErrorPageLabels>({
  title: "Something went wrong",
  body: "This page could not be shown because of a problem on our side. Please try again in a moment, or use the menu above to go to another page.",
  tryAgain: "Try again",
  home: "Home",
  reference: "Reference: {code}",
});

/**
 * Given once by the root layout, as the Share button's and the login popup's words are:
 * Next renders an error page in the browser, where there is no translator, and hands it
 * nothing but the error.
 */
export function ErrorPageLabelsProvider({
  labels,
  children,
}: {
  labels: ErrorPageLabels;
  children: ReactNode;
}) {
  return (
    <ErrorPageLabelsContext.Provider value={labels}>{children}</ErrorPageLabelsContext.Provider>
  );
}

export function useErrorPageLabels(): ErrorPageLabels {
  return useContext(ErrorPageLabelsContext);
}
