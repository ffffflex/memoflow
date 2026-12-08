import type { Row } from "./data";

export function tasksForToday(tasks: Row[], date: string) {
  return tasks.filter(row => {
    if (row.deleted_at) return false;
    if (row.task_type === "long_term") {
      return row.completed ? row.completed_at === date : String(row.start_date) <= date;
    }
    return !!row.end_date && String(row.start_date) <= date && date <= String(row.end_date)
      && (!row.completed || row.completed_at === date);
  });
}

export function mergeSavedRow(rows: Row[], saved: Row, matches: (row: Row) => boolean) {
  return rows.some(matches) ? rows.map(row => matches(row) ? saved : row) : [saved, ...rows];
}
