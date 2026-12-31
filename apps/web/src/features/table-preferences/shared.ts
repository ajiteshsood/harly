export const TABLE_PREFERENCE_KEYS = ["jobs"] as const;
export type TablePreferenceKey = (typeof TABLE_PREFERENCE_KEYS)[number];

export const TABLE_COLUMN_KEYS = {
  jobs: [
    "created",
    "updated",
    "client",
    "department",
    "location",
    "workplace",
    "type",
    "recruiters",
    "pendingCandidates",
    "candidates",
    "hires",
    "status",
  ],
} as const satisfies Record<TablePreferenceKey, readonly string[]>;

export type JobTableColumnKey = (typeof TABLE_COLUMN_KEYS.jobs)[number];

// Keep the familiar existing Jobs columns as the default. Additional columns
// are available from the column picker and are opt-in.
export const DEFAULT_TABLE_COLUMNS: Record<TablePreferenceKey, readonly string[]> = {
  jobs: ["created", "type", "pendingCandidates", "candidates", "status"],
};

export function normalizeTableColumns(
  tableKey: TablePreferenceKey,
  input: readonly string[],
): string[] {
  const allowed = new Set<string>(TABLE_COLUMN_KEYS[tableKey]);
  const seen = new Set<string>();
  // Preserve the user's chosen order rather than sorting back to schema order.
  return input.filter((key) => {
    if (!allowed.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
