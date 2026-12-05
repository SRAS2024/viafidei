import { Redirect } from "expo-router";
import type { ComponentType } from "react";

/**
 * Development only (DESIGN-1.1 §10.6): the parish web view's lock-down page, checked on a
 * device (src/parish/web/devFixture.tsx). A release build folds __DEV__ to false, so the
 * fixture is never bundled there, and this address goes to the Parish tab.
 */
const DevWebFixture: ComponentType | null = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require("@/parish/web/devFixture") as typeof import("@/parish/web/devFixture")).DevWebFixture
  : null;

export default function WebFixture() {
  if (!DevWebFixture) return <Redirect href="/parish" />;
  return <DevWebFixture />;
}
