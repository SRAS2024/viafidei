"use client";

import { useId, useState } from "react";

import type { ChangeLabels } from "@/app/profile/change-labels";
import { ChangeAlert, sendChange, type ChangeProblem } from "@/app/profile/member-change";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { LoginRequiredPopup } from "@/components/ui/LoginRequiredPopup";
import { fill } from "@/lib/i18n/fill";
import {
  DEGREES,
  HOLY_ORDERS_SLUGS,
  ITEM_SLUG,
  presetFor,
  type Degree,
  type SacramentKey,
} from "@/lib/sacraments/received";

import { HolyOrdersDialog, type HolyOrdersDialogLabels } from "./HolyOrdersDialog";
import { noteReceived, useReceived, type HeldRecord } from "./received-here";

export type SacramentAddLabels = {
  /** The words the control draws after its plus: "Baptism", "Received Anointing of the Sick". */
  drawn: string;
  /** The sacrament's name in what is said and asked: "Anointing of the Sick". */
  name: string;
  /** What a press does: add it, or (once added) ask before removing it. */
  hint: string;
  receivedHint: string;
  /** "{name} is now in your sacraments." and its opposite. */
  added: string;
  removed: string;
  /** "Remove {name} from your sacraments?" */
  removeQuestion: string;
  remove: string;
  cancel: string;
  saveFailed: string;
  removeFailed: string;
  /** The sign-in popup a signed-out reader gets. */
  signIn: string;
  loginCta: string;
  registerCta: string;
  close: string;
  change: ChangeLabels;
  /** Holy Orders' own words. */
  orders?: HolyOrdersDialogLabels & {
    /** "Change Ordination", drawn once Holy Orders is recorded. */
    change: string;
    /** "Change Ordination: {degree}", its name, which begins with what it draws. */
    changeNamed: string;
    /** "Ordination changed: {degree}." */
    changed: string;
    /** "Opens the three orders: deacon, priest and bishop." */
    hint: string;
    /** Holy Orders with each order ("Holy Orders: Priest"), and the one of before. */
    names: Readonly<Record<Degree | "none", string>>;
  };
};

type Props = {
  sacrament: SacramentKey;
  signedIn: boolean;
  /** The member's records of it as the page read them: Holy Orders may hold more than one. */
  records: HeldRecord[];
  labels: SacramentAddLabels;
};

type Milestone = { id: string; slug: string; tier: string };

/** Of a member's records of Holy Orders, the highest order: the one shown. */
function highest(records: readonly HeldRecord[]): HeldRecord | null {
  const rank = (r: HeldRecord) => HOLY_ORDERS_SLUGS.indexOf(r.slug);
  return [...records].sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

const degreeOf = (slug: string): Degree | null =>
  DEGREES.find((d) => slug === `holy-orders-${d}`) ?? null;

/**
 * In place of Save on each of the seven sacraments' pages: the member adds the sacrament to
 * those they have received, the sacrament milestones of Profile > Milestones (and of the apps).
 * A drawn plus and the sacrament's name; once added, a check mark and the same words, and a
 * press asks before removing it. Its name is exactly the words it draws, so a voice command
 * that says them finds it; what a press does is its description.
 *
 * Holy Orders opens the choice of the order received (HolyOrdersDialog), and once recorded
 * reads "Change Ordination". The highest order recorded is the one shown; changing it records
 * the new one first and then removes the others, so nothing is lost if the second step fails.
 * A signed-out reader is asked to log in. What was done is said in a polite status line;
 * what could not be done, in an alert under the control.
 */
export function SacramentAdd({ sacrament, signedIn, records: read, labels }: Props) {
  const records = useReceived(sacrament, read, labels);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ChangeProblem | null>(null);
  const [said, setSaid] = useState("");
  const [asking, setAsking] = useState<"login" | "remove" | "orders" | null>(null);
  const hintId = useId();

  const orders = sacrament === "holyOrders" ? labels.orders : undefined;
  const held = orders ? highest(records) : (records[0] ?? null);
  const degree = held ? degreeOf(held.slug) : null;
  const name = orders && held ? orders.names[degree ?? "none"] : labels.name;
  const next = `/sacraments/${ITEM_SLUG[sacrament]}`;

  /** Every sacrament milestone of the member's now, or null when they could not be read. */
  async function readAll(): Promise<Milestone[] | null> {
    const res = await sendChange<{ milestones: Milestone[] }>(
      "/api/milestones?tier=SACRAMENT",
      "GET",
    );
    return res.failure ? null : res.data.milestones;
  }

  /** Records a sacrament (Holy Orders: one order), or finds it recorded already. */
  async function record(slug: string, title: string): Promise<HeldRecord | null> {
    const res = await sendChange<{ milestone: Milestone }>("/api/milestones", "POST", {
      tier: "SACRAMENT",
      slug,
      title,
    });
    if (!res.failure) return { id: res.data.milestone.id, slug };
    // Recorded already, on another page or in an app: it is there all the same.
    if (res.failure === "conflict") {
      const found = (await readAll())?.find((m) => m.slug === slug);
      if (found) return { id: found.id, slug };
    }
    setProblem({ failure: res.failure, message: labels.saveFailed });
    return null;
  }

  /** Removes records; one already gone counts as removed. */
  async function removeAll(ids: readonly string[]): Promise<boolean> {
    for (const id of ids) {
      const res = await sendChange(`/api/milestones/${encodeURIComponent(id)}`, "DELETE");
      if (res.failure && res.failure !== "gone") {
        setProblem({ failure: res.failure, message: labels.removeFailed });
        return false;
      }
    }
    return true;
  }

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    setSaid("");
    try {
      await work();
    } finally {
      setBusy(false);
    }
  }

  const add = () =>
    run(async () => {
      if (sacrament === "holyOrders") return;
      const preset = presetFor(sacrament);
      const made = await record(preset.slug, preset.title);
      if (!made) return;
      noteReceived(sacrament, [made]);
      setSaid(fill(labels.added, { name }));
    });

  const choose = (chosen: Degree) => {
    setAsking(null);
    void run(async () => {
      if (!orders) return;
      const preset = presetFor("holyOrders", chosen);
      const made = await record(preset.slug, preset.title);
      if (!made) return;
      // The other orders the member holds, this page's and any recorded elsewhere meanwhile.
      const all = await readAll();
      const others = (all ?? records)
        .filter((m) => HOLY_ORDERS_SLUGS.includes(m.slug) && m.slug !== made.slug)
        .map((m) => m.id);
      if (!(await removeAll(others))) {
        // Both stand until the other can be removed; the alert says why it was not.
        noteReceived(sacrament, [made, ...records.filter((r) => r.id !== made.id)]);
        return;
      }
      noteReceived(sacrament, [made]);
      setSaid(
        held
          ? fill(orders.changed, { degree: orders.degrees[chosen] })
          : fill(labels.added, { name: orders.names[chosen] }),
      );
    });
  };

  const remove = () => {
    setAsking(null);
    void run(async () => {
      const all = sacrament === "holyOrders" ? await readAll() : null;
      const ids = [
        ...new Set([
          ...records.map((r) => r.id),
          ...(all ?? []).filter((m) => HOLY_ORDERS_SLUGS.includes(m.slug)).map((m) => m.id),
        ]),
      ];
      if (!(await removeAll(ids))) return;
      noteReceived(sacrament, []);
      setSaid(fill(labels.removed, { name }));
    });
  };

  function press() {
    if (busy) return;
    if (!signedIn) setAsking("login");
    else if (orders) setAsking("orders");
    else if (held) setAsking("remove");
    else void add();
  }

  const received = held !== null;
  const hint = orders ? orders.hint : received ? labels.receivedHint : labels.hint;
  const drawn = orders && received ? orders.change : labels.drawn;

  return (
    <div className="vf-sacrament-add">
      <button
        type="button"
        onClick={press}
        aria-pressed={orders ? undefined : received}
        aria-haspopup={orders ? "dialog" : undefined}
        aria-label={
          orders && received
            ? fill(orders.changeNamed, { degree: degree ? orders.degrees[degree] : name })
            : undefined
        }
        aria-describedby={hintId}
        aria-busy={busy}
        aria-disabled={busy}
        className="vf-btn vf-btn-sm vf-btn-ghost"
        data-received={received ? "true" : undefined}
      >
        {/* One run of text with the mark at its start, so long words wrap after it, between
            words, as the words of any button do, and the mark stays before the first. */}
        <span className="vf-sacrament-add-words">
          {received ? <CheckGlyph /> : <PlusGlyph />}
          {drawn}
        </span>
      </button>
      <span id={hintId} hidden>
        {hint}
      </span>
      <span role="status" className="sr-only">
        {said}
      </span>
      <ChangeAlert problem={problem} labels={labels.change} next={next} className="mt-2" />
      <LoginRequiredPopup
        open={asking === "login"}
        onClose={() => setAsking(null)}
        message={labels.signIn}
        loginLabel={labels.loginCta}
        registerLabel={labels.registerCta}
        closeLabel={labels.close}
      />
      <ConfirmDialog
        open={asking === "remove"}
        title={fill(labels.removeQuestion, { name })}
        body=""
        cancelLabel={labels.cancel}
        confirmLabel={labels.remove}
        destructive
        onCancel={() => setAsking(null)}
        onConfirm={remove}
      />
      {orders ? (
        <HolyOrdersDialog
          open={asking === "orders"}
          current={degree}
          received={received}
          labels={orders}
          onCancel={() => setAsking(null)}
          onChoose={choose}
          onRemove={() => setAsking("remove")}
        />
      ) : null}
    </div>
  );
}

/** A plus drawn as two lines, never the "+" sign, at the size of the words beside it. */
function PlusGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
      className="vf-btn-glyph"
    >
      <path d="M12 4.5 V19.5" />
      <path d="M4.5 12 H19.5" />
    </svg>
  );
}

/** The check mark once it is added. */
function CheckGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className="vf-btn-glyph"
    >
      <path d="M4.5 12.5 L9.5 17.5 L19.5 6.5" />
    </svg>
  );
}
