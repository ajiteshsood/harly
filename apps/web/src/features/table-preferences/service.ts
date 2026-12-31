import "server-only";

import { and, eq } from "drizzle-orm";
import { db, userTablePreferences } from "@harly/db";

import {
  DEFAULT_TABLE_COLUMNS,
  normalizeTableColumns,
  type TablePreferenceKey,
} from "./shared";

type Owner = { workspaceId: string; userId: string };

export async function getVisibleTableColumns(
  owner: Owner,
  tableKey: TablePreferenceKey,
): Promise<string[]> {
  const [row] = await db
    .select({ visibleColumns: userTablePreferences.visibleColumns })
    .from(userTablePreferences)
    .where(
      and(
        eq(userTablePreferences.workspaceId, owner.workspaceId),
        eq(userTablePreferences.userId, owner.userId),
        eq(userTablePreferences.tableKey, tableKey),
      ),
    )
    .limit(1);

  return row
    ? normalizeTableColumns(tableKey, row.visibleColumns)
    : [...DEFAULT_TABLE_COLUMNS[tableKey]];
}

export async function saveVisibleTableColumns(
  owner: Owner,
  tableKey: TablePreferenceKey,
  input: readonly string[],
): Promise<string[]> {
  const visibleColumns = normalizeTableColumns(tableKey, input);
  await db
    .insert(userTablePreferences)
    .values({
      workspaceId: owner.workspaceId,
      userId: owner.userId,
      tableKey,
      visibleColumns,
    })
    .onConflictDoUpdate({
      target: [
        userTablePreferences.workspaceId,
        userTablePreferences.userId,
        userTablePreferences.tableKey,
      ],
      set: { visibleColumns, updatedAt: new Date() },
    });
  return visibleColumns;
}
