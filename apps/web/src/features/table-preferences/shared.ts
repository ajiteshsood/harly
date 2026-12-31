export const TABLE_PREFERENCE_KEYS = ["jobs"] as const;
export type TablePreferenceKey = (typeof TABLE_PREFERENCE_KEYS)[number];

export const TABLE_COLUMN_KEYS = {
  jobs: ["created", "type", "pendingCandidates", "candidates", "status"],
} as const satisfies Record<TablePreferenceKey, readonly string[]>;

export type JobTableColumnKey = (typeof TABLE_COLUMN_KEYS.jobs)[number];

export const DEFAULT_TABLE_COLUMNS: Record<TablePreferenceKey, readonly string[]> = {
  jobs: TABLE_COLUMN_KEYS.jobs,
};

export function normalizeTableColumns(
  tableKey: TablePreferenceKey,
  input: readonly string[],
): string[] {
  const selected = new Set(input);
  return TABLE_COLUMN_KEYS[tableKey].filter((key) => selected.has(key));
}
