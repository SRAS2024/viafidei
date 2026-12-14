"""When the engine runs the site's planner again on its own."""

from worker import REPLAN_EVERY_S, replan_due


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
