import test from "node:test";
import assert from "node:assert/strict";
import { findDueTasks } from "../public/reminders.js";

test("returns only incomplete tasks whose due date has passed", () => {
  const tasks = [
    { id: "due", dueAt: "2026-11-18T15:00:00.000Z", completed: false },
    { id: "future", dueAt: "2026-11-20T15:00:00.000Z", completed: false },
    { id: "done", dueAt: "2026-11-17T15:00:00.000Z", completed: true },
    { id: "no-date", dueAt: null, completed: false },
    { id: "invalid-date", dueAt: "not-a-date", completed: false },
  ];

  assert.deepEqual(findDueTasks(tasks, Date.parse("2026-11-19T15:00:00.000Z")), [tasks[0]]);
});

test("includes a task when it becomes due at the current time", () => {
  const dueAt = "2026-11-19T15:00:00.000Z";
  assert.equal(findDueTasks([{ dueAt, completed: false }], Date.parse(dueAt)).length, 1);
});
