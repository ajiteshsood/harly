"use server";

import { z } from "zod";
import { requirePermission } from "@/features/workspaces/permissions-server";

import { saveVisibleTableColumns, saveTableColumnWidths } from "./service";
import { TABLE_PREFERENCE_KEYS, TABLE_COLUMN_KEYS } from "./shared";

export type SaveTablePreferenceResult =
  | { success: true; visibleColumns: string[] }
  | { success: false; error: string };

export async function saveTablePreferenceAction(input: {
  tableKey: "jobs";
  visibleColumns: string[];
}): Promise<SaveTablePreferenceResult> {
  const parsed = z.object({
    tableKey: z.enum(TABLE_PREFERENCE_KEYS),
    visibleColumns: z.array(z.string()).max(20),
  }).safeParse(input);
  if (!parsed.success) return { success: false, error: "Invalid table preference." };

  const allowed: ReadonlySet<string> = new Set(TABLE_COLUMN_KEYS[parsed.data.tableKey]);
  if (parsed.data.visibleColumns.some((column) => !allowed.has(column))) {
    return { success: false, error: "Invalid table column." };
  }

  try {
    const { organization, user } = await requirePermission("jobs:view");
    const visibleColumns = await saveVisibleTableColumns(
      { workspaceId: organization.id, userId: user.id },
      parsed.data.tableKey,
      parsed.data.visibleColumns,
    );
    return { success: true, visibleColumns };
  } catch {
    return { success: false, error: "Could not save table preferences." };
  }
}


export async function saveTableColumnWidthsAction(input: {
  tableKey: "jobs";
  columnWidths: Record<string, number>;
}): Promise<{ success: true; columnWidths: Record<string, number> } | { success: false; error: string }> {
  const parsed = z.object({
    tableKey: z.enum(TABLE_PREFERENCE_KEYS),
    columnWidths: z.record(z.string(), z.number().finite().min(90).max(520)),
  }).safeParse(input);
  if (!parsed.success) return { success: false, error: "Invalid column widths." };

  const allowed = new Set<string>(TABLE_COLUMN_KEYS[parsed.data.tableKey]);
  if (Object.keys(parsed.data.columnWidths).some((key) => !allowed.has(key))) {
    return { success: false, error: "Invalid table column." };
  }
  try {
    const { organization, user } = await requirePermission("jobs:view");
    const columnWidths = await saveTableColumnWidths(
      { workspaceId: organization.id, userId: user.id },
      parsed.data.tableKey,
      parsed.data.columnWidths,
    );
    return { success: true, columnWidths };
  } catch {
    return { success: false, error: "Could not save column widths." };
  }
}
