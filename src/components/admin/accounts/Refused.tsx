import { PageMessage } from "@/components/admin/PageMessage";
import type { Refusal } from "@/lib/accounts/outcomes";

/**
 * Why a form was refused, between its heading and its fields. It takes the focus as the page
 * loads, and the field it is about is marked invalid and described by it (`id`).
 */
export function Refused({ id, refusal }: { id: string; refusal: Refusal | null }) {
  if (!refusal) return null;
  return (
    <div id={id}>
      <PageMessage tone="problem">{refusal.sentence}</PageMessage>
    </div>
  );
}
