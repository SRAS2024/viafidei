"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Disclosure } from "@/components/ui/Disclosure";
import { SentenceWithLink } from "@/components/ui/SentenceWithLink";
import { useLocalToday } from "@/components/ui/useLocalToday";
import { fill } from "@/lib/i18n/fill";
import { LandingNotice } from "../LandingNotice";
import { useLastRead } from "../useLastRead";
import { CreateGoalForm } from "./GoalForms";
import { GoalCard, type GoalLeaves } from "./GoalCard";
import type { GoalView, ReadGoals } from "./goal-view";
import type { GoalLabels } from "./labels";

type FocusTarget = "new" | "completed" | "archived" | "first-goal";

/**
 * The goals as the reader left them, by the list the server sent. Back brings that list
 * again just as it was sent, without what has been done to it here since.
 */
const leftAs = new WeakMap<ReadGoals, ReadGoals>();

/**
 * The goals a member is working on, with those put away folded below them. Finished ones
 * live on a page of their own, so that this list stays short: here there is a link to it,
 * with how many there are.
 */
export function GoalManager({ read, labels }: { read: ReadGoals | null; labels: GoalLabels }) {
  const last = useLastRead(read);
  if (last) return <Goals read={last} labels={labels} />;
  return (
    <p role="alert" className="vf-notice vf-notice-error">
      {labels.change.loadFailed}
    </p>
  );
}

function Goals({ read, labels }: { read: ReadGoals; labels: GoalLabels }) {
  const [{ goals, completedCount }, setShown] = useState(() => leftAs.get(read) ?? read);
  const [showCreate, setShowCreate] = useState(false);
  const [lastRead, setLastRead] = useState(read);
  // Whether anything has been changed or typed here since the page appeared.
  const [touched, setTouched] = useState(false);
  const router = useRouter();
  const today = useLocalToday();
  const newGoalRef = useRef<HTMLButtonElement>(null);
  const completedLinkRef = useRef<HTMLAnchorElement>(null);
  const archivedRef = useRef<HTMLDivElement>(null);
  const activeListRef = useRef<HTMLDivElement>(null);
  // A goal that leaves the list its card was in takes its focused button with it, and a new
  // one has just arrived. Focus moves to where things went, which also tells a screen reader
  // what happened; where there is nothing to go to, a notice says it and takes focus.
  const [focusRequest, setFocusRequest] = useState<{ to: FocusTarget } | null>(null);
  const [notice, setNotice] = useState<{ text: string } | null>(null);

  // The goals have been read again. Back may have brought a list from before the last change,
  // so as long as nothing was touched here all of it is taken. After that what is shown is
  // the newer, perhaps with something half typed in a card, and only the count is taken.
  if (read !== lastRead) {
    setLastRead(read);
    setShown((shown) => (touched ? { ...shown, completedCount: read.completedCount } : read));
  }

  useEffect(() => {
    leftAs.set(read, { goals, completedCount });
  }, [read, goals, completedCount]);

  useEffect(() => {
    if (!focusRequest) return;
    const { to } = focusRequest;
    if (to === "completed") {
      completedLinkRef.current?.focus();
    } else if (to === "archived") {
      archivedRef.current?.querySelector("button")?.focus();
    } else if (to === "first-goal") {
      activeListRef.current?.querySelector("h2")?.focus();
    } else {
      newGoalRef.current?.focus();
    }
  }, [focusRequest]);

  function setGoals(change: (goals: GoalView[]) => GoalView[]) {
    setTouched(true);
    setShown((shown) => ({ ...shown, goals: change(shown.goals) }));
  }

  function countCompleted() {
    setTouched(true);
    setShown((shown) => ({ ...shown, completedCount: shown.completedCount + 1 }));
  }

  function goTo(to: FocusTarget) {
    setNotice(null);
    setFocusRequest({ to });
  }

  function handleCreated(goal: GoalView) {
    setShowCreate(false);
    // "Already Completed" creates a finished goal, which belongs on the completed
    // page, not in this list.
    if (goal.status === "COMPLETED") {
      countCompleted();
      goTo("completed");
    } else {
      setGoals((prev) => [goal, ...prev.filter((g) => g.id !== goal.id)]);
      goTo("first-goal");
    }
    // The profile page counts the goals.
    router.refresh();
  }

  function handleLeave(goal: GoalView, how: GoalLeaves) {
    // What was changed last comes first, as the server lists them.
    const putFirst = (status: "ACTIVE" | "ARCHIVED") =>
      setGoals((prev) => [
        ...prev.filter((g) => g.id === goal.id).map((g) => ({ ...g, status })),
        ...prev.filter((g) => g.id !== goal.id),
      ]);
    if (how === "restored") {
      putFirst("ACTIVE");
      goTo("first-goal");
      return;
    }
    if (how === "archived") {
      putFirst("ARCHIVED");
      goTo("archived");
      return;
    }
    // Completed goals live on their own page from now on, and deleted ones nowhere.
    setGoals((prev) => prev.filter((g) => g.id !== goal.id));
    router.refresh();
    if (how === "deleted") {
      setNotice({ text: fill(labels.deleted, { name: goal.title }) });
      return;
    }
    countCompleted();
    if (how === "already_done") setNotice({ text: fill(labels.alreadyDone, { name: goal.title }) });
    else goTo("completed");
  }

  const active = goals.filter((g) => g.status !== "ARCHIVED");
  // Put away, folded at the foot of the list, and one press from being brought back.
  const archived = goals.filter((g) => g.status === "ARCHIVED");

  const cards = (shown: GoalView[]) =>
    shown.map((goal) => (
      <GoalCard
        key={goal.id}
        goal={goal}
        today={today}
        labels={labels}
        onChange={(change) =>
          setGoals((prev) => prev.map((g) => (g.id === goal.id ? change(g) : g)))
        }
        onLeave={(how) => handleLeave(goal, how)}
      />
    ));

  return (
    <div onInput={() => setTouched(true)}>
      <div className="vf-toolbar">
        <button
          ref={newGoalRef}
          type="button"
          className="vf-btn vf-btn-primary"
          aria-expanded={showCreate}
          onClick={() => setShowCreate((v) => !v)}
        >
          {labels.newGoal}
        </button>
        {completedCount > 0 ? (
          <Link
            ref={completedLinkRef}
            href="/profile/goals/completed"
            className="vf-btn vf-btn-ghost"
          >
            {fill(labels.viewCompleted, { count: completedCount })}
          </Link>
        ) : null}
      </div>

      <LandingNotice notice={notice} />

      <CreateGoalForm
        open={showCreate}
        labels={labels}
        onCreated={handleCreated}
        onCancel={() => {
          setShowCreate(false);
          goTo("new");
        }}
      />

      {goals.length === 0 && !showCreate ? (
        <p className="vf-section-lede text-center">
          {completedCount > 0 ? (
            <SentenceWithLink
              sentence={labels.emptyRevisit}
              link={
                <Link href="/profile/goals/completed" className="vf-link">
                  {labels.emptyRevisitLink}
                </Link>
              }
            />
          ) : (
            labels.empty
          )}
        </p>
      ) : null}

      {active.length > 0 ? (
        <div ref={activeListRef} className="vf-panel-list">
          {cards(active)}
        </div>
      ) : null}

      {archived.length > 0 ? (
        <div ref={archivedRef} className="mt-[var(--space-related)]">
          <Disclosure title={fill(labels.archivedCount, { count: archived.length })}>
            <div className="vf-panel-list">{cards(archived)}</div>
          </Disclosure>
        </div>
      ) : null}
    </div>
  );
}
