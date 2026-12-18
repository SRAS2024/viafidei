"""When the engine runs the site's planner again on its own."""

import ast
from pathlib import Path

from worker import REPLAN_EVERY_S, REPLAN_RETRY_S, plan_interval_after, replan_due


def test_plans_at_the_first_idle_moment_of_a_run():
    assert replan_due(None, 5.0)


def test_plans_again_only_a_day_later():
    assert not replan_due(100.0, 100.0 + 3600)
    assert not replan_due(100.0, 100.0 + REPLAN_EVERY_S - 1)
    assert replan_due(100.0, 100.0 + REPLAN_EVERY_S)


def test_the_daily_plan_asks_the_planner_to_skip_when_nothing_changed(tmp_path, monkeypatch):
    import worker

    tsx = tmp_path / "node_modules" / ".bin" / "tsx"
    plan = tmp_path / "scripts" / "pray-along-plan.ts"
    tsx.parent.mkdir(parents=True)
    plan.parent.mkdir(parents=True)
    tsx.write_text("")
    plan.write_text("")
    monkeypatch.setattr(worker, "PROJECT_DIR", tmp_path)
    started = []

    class Planner:
        pid = 4242

    def popen(cmd, **kwargs):
        started.append((cmd, kwargs))
        return Planner()

    monkeypatch.setattr(worker.subprocess, "Popen", popen)
    assert worker.start_replan() is not None
    [(cmd, kwargs)] = started
    assert cmd == [str(tsx), str(plan), "--if-changed"]
    assert kwargs["cwd"] == str(tmp_path)


def test_a_clock_set_back_plans_at_once_rather_than_never():
    assert replan_due(1_800_000_000.0, 1_700_000_000.0)


def test_a_failed_plan_is_tried_again_in_an_hour():
    assert plan_interval_after(0) == REPLAN_EVERY_S
    assert plan_interval_after(1) == REPLAN_RETRY_S
    assert plan_interval_after(-15) == REPLAN_RETRY_S  # stopped by a signal
    assert REPLAN_RETRY_S == 3600 < REPLAN_EVERY_S
    last = 100.0
    assert not replan_due(last, last + REPLAN_RETRY_S - 1, plan_interval_after(1))
    assert replan_due(last, last + REPLAN_RETRY_S, plan_interval_after(1))


def test_the_daily_timer_runs_on_the_wall_clock():
    # time.monotonic() stands still while a Mac sleeps: with it, "once a day" ran once in
    # five days on the owner's Mac (2026-12-13 to 2026-12-18). The worker's loop must time
    # plans with time.time().
    tree = ast.parse((Path(__file__).resolve().parent.parent / "worker.py").read_text())
    calls = {
        f"{n.func.value.id}.{n.func.attr}"
        for n in ast.walk(tree)
        if isinstance(n, ast.Call)
        and isinstance(n.func, ast.Attribute)
        and isinstance(n.func.value, ast.Name)
        and n.func.value.id == "time"
    }
    assert "time.monotonic" not in calls
    assert "time.time" in calls
