import type { ReactNode } from "react";
import { ReadAgain } from "./ReadAgain";

export default function ProfileLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ReadAgain readAt={Date.now()} />
      {children}
    </>
  );
}
