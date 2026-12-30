/** The one state an account can be in beside the ordinary one, in words. */
export function HeldPill() {
  return (
    <span className="admin__pill" data-status="suspended">
      On hold
    </span>
  );
}
