import type { AdminStatus } from "@/lib/admin/directory";
import { When } from "./When";

/** Where an added admin stands, in words. */
export function AdminStatusText({ status, now }: { status: AdminStatus; now: Date }) {
  switch (status.kind) {
    case "active":
      return <>Active</>;
    case "disabled":
      return <>Disabled</>;
    case "invite_expired":
      return <>Invitation expired</>;
    case "invited":
      return (
        <>
          Invited, link expires <When at={status.expiresAt} now={now} />
        </>
      );
  }
}
