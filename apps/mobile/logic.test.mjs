import test from "node:test";
import assert from "node:assert/strict";
import { localDateKey, occursOnDate, getPreviousOccurrences } from "../../lib/recurring-plans.ts";
import { parseLeetCodePlan, resolvePlanDates } from "../../lib/leetcode-plan-parser.ts";
import { tasksForToday, mergeSavedRow } from "./task-logic.ts";

test("rapid saves keep Today order and a completed task stays in the denominator", () => {
  const date = "2026-12-08";
  const tasks = ["one", "two", "three"].map(id => ({ id, task_type: "long_term", start_date: date, completed: false }));
  const saved = { ...tasks[1], completed: true, completed_at: date };
  const updated = mergeSavedRow(tasks, saved, row => row.id === saved.id);
  const today = tasksForToday(updated, date);
  assert.deepEqual(today.map(row => row.id), ["one", "two", "three"]);
  assert.equal(today.filter(row => row.completed).length, 1);
  assert.deepEqual(tasksForToday(updated, "2026-12-09").map(row => row.id), ["one", "three"]);
});

test("local calendar day changes at midnight", () => {
  assert.equal(localDateKey(new Date(2026, 11, 6, 23, 59)), "2026-12-06");
  assert.equal(localDateKey(new Date(2026, 11, 7, 0, 0)), "2026-12-07");
});

test("delaying an interval plan keeps earlier occurrences", () => {
  const plan = {
    id: "gym", title: "Gym", description: "", category: "health", startDate: "2026-12-02",
    recurrenceType: "interval_days", intervalValue: 2, weekdays: [], dayOfMonth: null,
    endDate: null, active: true,
  };
  const shifts = [{ id: "shift", planId: plan.id, effectiveDate: "2026-12-06", shiftDays: 1, createdAt: "" }];
  assert.equal(occursOnDate(plan, "2026-12-06", shifts), false);
  assert.equal(occursOnDate(plan, "2026-12-07", shifts), true);
  assert.equal(occursOnDate(plan, "2026-12-09", shifts), true);
  assert.deepEqual(getPreviousOccurrences(plan, "2026-12-06", 2, shifts), ["2026-12-04", "2026-12-02"]);
  const twice = [...shifts, { ...shifts[0], id: "second", effectiveDate: "2026-12-07" }];
  assert.equal(occursOnDate(plan, "2026-12-07", twice), false);
  assert.equal(occursOnDate(plan, "2026-12-08", twice), true);
  assert.equal(occursOnDate(plan, "2026-12-10", twice), true);
  assert.deepEqual(getPreviousOccurrences(plan, "2026-12-07", 2, twice), ["2026-12-04", "2026-12-02"]);
});

test("shared LeetCode parser distributes an undated plan", () => {
  const plan = parseLeetCodePlan("1. Two Sum\n20. Valid Parentheses");
  const resolved = resolvePlanDates(plan.problems, "2026-12-06", 1);
  assert.deepEqual(resolved.map(problem => [problem.problemNumber, problem.plannedDate]), [
    [1, "2026-12-06"], [20, "2026-12-07"],
  ]);
});
