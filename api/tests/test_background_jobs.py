"""The app's timed work (core/database.py, run_jobs): meeting reminders go out with nobody on the site."""

import asyncio
from types import SimpleNamespace

from trove import main
from trove.core import database as core_database
from trove.meetings.service import send_reminders
from trove.notifications.service import send_due


def test_reminders_and_the_outbox_are_on_the_timer():
    assert [send_reminders, send_due] == main.JOBS


async def test_jobs_wait_for_the_database_then_keep_running_past_a_failure(monkeypatch):
    monkeypatch.setattr(core_database, "JOB_SECONDS", 0.01)
    monkeypatch.setattr(core_database, "RECONNECT_SECONDS", 0.01)
    app = SimpleNamespace(state=SimpleNamespace(database="db", database_ready=False))
    stop = asyncio.Event()
    ran = []

    async def broken(database):
        raise RuntimeError("no")

    async def count(database):
        ran.append(database)
        if len(ran) == 2:
            stop.set()

    task = asyncio.create_task(core_database.run_jobs(app, [broken, count], stop))
    await asyncio.sleep(0.05)
    assert ran == []
    app.state.database_ready = True
    await asyncio.wait_for(task, timeout=5)
    assert ran == ["db", "db"]
