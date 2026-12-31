import "server-only";

import { and, eq } from "drizzle-orm";
import { db, userTablePreferences } from "@harly/db";

import {
  DEFAULT_TABLE_COLUMNS,
  normalizeTableColumns,
  TABLE_COLUMN_KEYS,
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

 
const MIN_COLUMN_WIDTH = 90;
const MAX_COLUMN_WIDTH = 520;

export async function getTableColumnWidths(
  owner: Owner,
  tableKey: TablePreferenceKey,
): Promise<Record<string, number>> {
  const [row] = await db
    .select({ columnWidths: userTablePreferences.columnWidths })
    .from(userTablePreferences)
    .where(and(
      eq(userTablePreferences.workspaceId, owner.workspaceId),
      eq(userTablePreferences.userId, owner.userId),
      eq(userTablePreferences.tableKey, tableKey),
    ))
    .limit(1);
  const allowed = new Set<string>(TABLE_COLUMN_KEYS[tableKey]);
  const widths: Record<string, number> = {};
  for (const [key, value] of Object.entries(row?.columnWidths ?? {})) {
    if (allowed.has(key) && Number.isFinite(value)) {
      widths[key] = Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, Math.round(value)));
    }
  }
  return widths;
}

export async function saveTableColumnWidths(
  owner: Owner,
  tableKey: TablePreferenceKey,
  input: Record<string, number>,
): Promise<Record<string, number>> {
  const allowed = new Set<string>(TABLE_COLUMN_KEYS[tableKey]);
  const columnWidths: Record<string, number> = {};
  for (const [key, value] of Object.entries(input)) {
    if (allowed.has(key) && Number.isFinite(value)) {
      columnWidths[key] = Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, Math.round(value)));
    }
  }
  await db.insert(userTablePreferences).values({
    workspaceId: owner.workspaceId,
    userId: owner.userId,
    tableKey,
    visibleColumns: [...DEFAULT_TABLE_COLUMNS[tableKey]],
    columnWidths,
  }).onConflictDoUpdate({
    target: [userTablePreferences.workspaceId, userTablePreferences.userId, userTablePreferences.tableKey],
    set: { columnWidths, updatedAt: new Date() },
  });
  return columnWidths;
}
