import test from "node:test";
import assert from "node:assert/strict";
import { localDateKey, occursOnDate, getPreviousOccurrences } from "../../lib/recurring-plans.ts";
import { parseLeetCodePlan, resolvePlanDates } from "../../lib/leetcode-plan-parser.ts";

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
});

test("shared LeetCode parser distributes an undated plan", () => {
  const plan = parseLeetCodePlan("1. Two Sum\n20. Valid Parentheses");
  const resolved = resolvePlanDates(plan.problems, "2026-12-06", 1);
  assert.deepEqual(resolved.map(problem => [problem.problemNumber, problem.plannedDate]), [
    [1, "2026-12-06"], [20, "2026-12-07"],
  ]);
});
