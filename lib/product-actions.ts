export const productActions = ["today", "leetcode", "new-task", "new-memo", "recurring", "clipboard"] as const;
export type ProductAction = typeof productActions[number];

export function parseProductAction(value: unknown): ProductAction | null {
  return productActions.find(action => action === value) ?? null;
}
