"use client";

import { useMemo, useRef, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { toast } from "@/lib/notification-island/toast";
import { saveTablePreferenceAction, saveTableColumnWidthsAction } from "@/features/table-preferences/actions";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { Search } from "lucide-react";

import { JobStatusBadge } from "@/components/ui/StatusBadge";
import {
  JobActionsMenu,
  type JobActionsPermissions,
} from "@/features/jobs/JobActionsMenu";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FilterPill, FILTER_ALL } from "@/components/ui/FilterPill";
import {
  HumanTable,
  HumanTableHead,
  Td,
  Th,
  Tr,
} from "@/components/ui/human-table";
import { ShortDate } from "@/lib/date-hydration";
import { JobIdentity } from "@/features/jobs/JobIdentity";
import { ClientFilterCombobox } from "@/features/jobs/ClientFilterCombobox";
import { canonicalDepartments, departmentKey } from "@/features/jobs/department";
import {
  EMPLOYMENT_TYPES,
  WORKPLACE_TYPES,
  useEnumLabels,
} from "@/lib/enum-labels";

export type JobRow = {
  id: string;
  title: string;
  slug: string;
  department: string | null;
  clientName: string | null;
  location: string | null;
  employmentType: string;
  workplaceType: string;
  status: "draft" | "open" | "closed";
  applicants: number;
  activeApplicants: number;
  hiredApplicants: number;
  newApplicants: number;
  openings: number;
  createdAt: Date;
  updatedAt: Date;
  recruiterNames: string[];
};

type SortKey = "recent" | "oldest" | "applicants" | "title";


const STATUS_OPTIONS = ["draft", "open", "closed"];
const EMPLOYMENT_OPTIONS: string[] = [...EMPLOYMENT_TYPES];
const WORKPLACE_OPTIONS: string[] = [...WORKPLACE_TYPES];

const SORT_OPTIONS = ["recent", "oldest", "applicants", "title"];
export function JobsTable({
  jobs,
  boardBase,
  permissions,
  visibleColumns,
  columnWidths,
}: {
  jobs: JobRow[];
  /** Public board base of the workspace (`getPublicBoardBase`). */
  boardBase: string;
  permissions: JobActionsPermissions;
  visibleColumns: string[];
  columnWidths: Record<string, number>;
}) {
  const t = useTranslations("jobs.table");
  const labels = useEnumLabels();
  const router = useRouter();
  const statusLabels = { draft: t("draft"), open: t("open"), closed: t("closed") };
  const sortLabels = { recent: t("mostRecent"), oldest: t("oldest"), applicants: t("mostApplicants"), title: t("titleAZ") };
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState(FILTER_ALL);
  const [dept, setDept] = useState(FILTER_ALL);
  const [client, setClient] = useState(FILTER_ALL);
  const [employment, setEmployment] = useState(FILTER_ALL);
  const [workplace, setWorkplace] = useState(FILTER_ALL);
  const [sortKey, setSortKey] = useState<SortKey>("recent");
  const [visibleColumnKeys, setVisibleColumnKeys] = useState(visibleColumns);
  const [widths, setWidths] = useState(columnWidths);
  const widthsRef = useRef(columnWidths);
  const persistedWidthsRef = useRef(columnWidths);
  const [savingColumns, setSavingColumns] = useState(false);
  // Serialize visibility and ordering writes so a stale failed request cannot
  // roll the UI back over a newer preference change.
  const columnSaveInFlightRef = useRef(false);
  const [draggedColumn, setDraggedColumn] = useState<string | null>(null);
  const [resizing, setResizing] = useState<{ key: string; startX: number; startWidth: number } | null>(null);

  async function toggleColumn(column: string, checked: boolean) {
    if (columnSaveInFlightRef.current) return;
    columnSaveInFlightRef.current = true;
    const previous = visibleColumnKeys;
    const next = checked
      ? [...previous, column]
      : previous.filter((value) => value !== column);
    setVisibleColumnKeys(next);
    setSavingColumns(true);
    try {
      const result = await saveTablePreferenceAction({ tableKey: "jobs", visibleColumns: next });
      if (!result.success) {
        setVisibleColumnKeys(previous);
        toast.error(t("saveColumnsError"));
      }
    } catch {
      setVisibleColumnKeys(previous);
      toast.error(t("saveColumnsError"));
    } finally {
      columnSaveInFlightRef.current = false;
      setSavingColumns(false);
    }
  }

  async function persistOrder(next: string[]) {
    if (columnSaveInFlightRef.current) return;
    columnSaveInFlightRef.current = true;
    const previous = visibleColumnKeys;
    setVisibleColumnKeys(next);
    setSavingColumns(true);
    try {
      const result = await saveTablePreferenceAction({ tableKey: "jobs", visibleColumns: next });
      if (!result.success) throw new Error("Could not save column order.");
    } catch {
      setVisibleColumnKeys(previous);
      toast.error(t("saveColumnsError"));
    } finally {
      columnSaveInFlightRef.current = false;
      setSavingColumns(false);
    }
  }

  async function persistWidths(next: Record<string, number>) {
    try {
      const result = await saveTableColumnWidthsAction({ tableKey: "jobs", columnWidths: next });
      if (!result.success) throw new Error("Could not save column widths.");
      persistedWidthsRef.current = result.columnWidths;
    } catch {
      const previous = persistedWidthsRef.current;
      widthsRef.current = previous;
      setWidths(previous);
      toast.error(t("saveColumnsError"));
    }
  }

  function startResize(event: React.PointerEvent<HTMLSpanElement>, key: string) {
    event.preventDefault();
    event.stopPropagation();
    const startWidth = widths[key] ?? (key === "recruiters" ? 190 : key === "pendingCandidates" ? 180 : 145);
    event.currentTarget.setPointerCapture(event.pointerId);
    setResizing({ key, startX: event.clientX, startWidth });
  }

  function moveResize(event: React.PointerEvent<HTMLSpanElement>) {
    if (!resizing) return;
    const width = Math.min(520, Math.max(90, resizing.startWidth + event.clientX - resizing.startX));
    const next = { ...widthsRef.current, [resizing.key]: width };
    widthsRef.current = next;
    setWidths(next);
  }

  async function finishResize(event: React.PointerEvent<HTMLSpanElement>) {
    if (!resizing) return;
    const finalWidth = Math.min(520, Math.max(90, resizing.startWidth + event.clientX - resizing.startX));
    const finalWidths = { ...widthsRef.current, [resizing.key]: finalWidth };
    widthsRef.current = finalWidths;
    setWidths(finalWidths);
    setResizing(null);
    await persistWidths(finalWidths);
  }

  function cancelResize() {
    if (!resizing) return;
    const restoredWidths = { ...widthsRef.current, [resizing.key]: resizing.startWidth };
    widthsRef.current = restoredWidths;
    setWidths(restoredWidths);
    setResizing(null);
  }

  function columnStyle(key: string): React.CSSProperties | undefined {
    const width = widths[key];
    return width ? { width, minWidth: width, maxWidth: width } : undefined;
  }

  function handleDrop(target: string) {
    if (!draggedColumn || draggedColumn === target) return;
    const next = [...visibleColumnKeys];
    const from = next.indexOf(draggedColumn);
    const to = next.indexOf(target);
    if (from < 0 || to < 0) return;
    next.splice(from, 1);
    next.splice(to, 0, draggedColumn);
    setDraggedColumn(null);
    void persistOrder(next);
  }

  const isColumnVisible = (column: string) => visibleColumnKeys.includes(column);

  // "Engineering" and "engineering" are one department.
  const departments = useMemo(
    () => canonicalDepartments(jobs.map((j) => j.department)),
    [jobs],
  );
  const clients = useMemo(
    () => canonicalDepartments(jobs.map((j) => j.clientName)),
    [jobs],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = jobs.filter((j) => {
      if (q) {
        const haystack = [j.title, j.department, j.clientName, j.location]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (status !== FILTER_ALL && j.status !== status) return false;
      if (dept !== FILTER_ALL && departmentKey(j.department) !== departmentKey(dept)) return false;
      if (client !== FILTER_ALL && departmentKey(j.clientName) !== departmentKey(client)) return false;
      if (employment !== FILTER_ALL && j.employmentType !== employment)
        return false;
      if (workplace !== FILTER_ALL && j.workplaceType !== workplace) return false;
      return true;
    });

    return [...base].sort((a, b) => {
      if (sortKey === "title") return a.title.localeCompare(b.title);
      if (sortKey === "applicants") return b.applicants - a.applicants;
      if (sortKey === "oldest")
        return a.createdAt.getTime() - b.createdAt.getTime();
      return b.createdAt.getTime() - a.createdAt.getTime();
    });
  }, [jobs, query, status, dept, client, employment, workplace, sortKey]);

  const filtersActive =
    status !== FILTER_ALL ||
    dept !== FILTER_ALL ||
    client !== FILTER_ALL ||
    employment !== FILTER_ALL ||
    workplace !== FILTER_ALL ||
    query.trim() !== "";

  function clearFilters() {
    setQuery("");
    setStatus(FILTER_ALL);
    setDept(FILTER_ALL);
    setClient(FILTER_ALL);
    setEmployment(FILTER_ALL);
    setWorkplace(FILTER_ALL);
  }

  return (
    <Card className="gap-0 py-0">
      {/* Filter bar: search + pill filters */}
      <div className="flex flex-wrap items-center gap-2 px-4 py-4 sm:px-5">
        <div className="relative w-full sm:w-64">
          <Search aria-hidden className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-soft-ink" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("search")}
            aria-label={t("search")}
            className="h-9 rounded-full border-transparent bg-card-inset pl-9 shadow-none md:text-small"
          />
        </div>
        <FilterPill
          label={t("status")}
          value={status}
          onChange={setStatus}
          options={STATUS_OPTIONS}
          labelMap={statusLabels}
        />
        <FilterPill
          label={t("department")}
          value={dept}
          onChange={setDept}
          options={departments}
        />
        <ClientFilterCombobox clients={clients} value={client} onChange={setClient} />
        <FilterPill
          label={t("type")}
          value={employment}
          onChange={setEmployment}
          options={EMPLOYMENT_OPTIONS}
          labelMap={Object.fromEntries(
            EMPLOYMENT_OPTIONS.map((o) => [o, labels.employmentType(o)]),
          )}
        />
        <FilterPill
          label={t("workplace")}
          value={workplace}
          onChange={setWorkplace}
          options={WORKPLACE_OPTIONS}
          labelMap={Object.fromEntries(
            WORKPLACE_OPTIONS.map((o) => [o, labels.workplaceType(o)]),
          )}
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline" size="sm" className="h-9 rounded-full border-transparent bg-soft-kraft px-3.5 shadow-none hover:bg-row-wash">
              <SlidersHorizontal className="size-3.5" />
              {t("columns")}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-52">
            <DropdownMenuLabel>{t("chooseColumns")}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {(["created", "updated", "client", "department", "location", "workplace", "type", "recruiters", "pendingCandidates", "candidates", "hires", "status"] as const).map((column) => (
              <DropdownMenuCheckboxItem key={column} checked={isColumnVisible(column)} disabled={savingColumns} onCheckedChange={(checked) => void toggleColumn(column, checked)}>
                {t(column === "client" ? "clientColumn" : column)}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <FilterPill
          label={t("sort")}
          value={sortKey}
          onChange={(v) => setSortKey(v as SortKey)}
          options={SORT_OPTIONS}
          labelMap={sortLabels}
          allValue="recent"
        />
        {filtersActive ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={clearFilters}
            className="rounded-full text-soft-ink"
          >
            {t("clear")}
          </Button>
        ) : null}
      </div>

      <p className="border-t border-hairline px-4 py-3 text-[13px] text-soft-ink sm:px-5" aria-live="polite">
        {t("total")}{" "}
        <span className="tabular-nums text-near-ink">{t("items", { count: filtered.length })}</span>
      </p>

      {filtered.length > 0 ? (
        <HumanTable className="px-2 pb-3">
          <HumanTableHead>
            <Th>{t("jobTitle")}</Th>
            {visibleColumnKeys.map((column) => (
              <Th key={column} style={columnStyle(column)} draggable
                onDragStart={(event) => {
                  if (resizing || (event.target instanceof HTMLElement && event.target.closest('[role="separator"]'))) {
                    event.preventDefault();
                    return;
                  }
                  setDraggedColumn(column);
                }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => handleDrop(column)}
                className="relative cursor-grab select-none">
                <span>{t(column === "client" ? "clientColumn" : column)}</span>
                <span role="separator" aria-orientation="vertical" aria-label={"Resize " + column + " column"}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize touch-none"
                  onPointerDown={(event) => startResize(event, column)}
                  onPointerMove={moveResize}
                  onPointerUp={(event) => void finishResize(event)}
                  onPointerCancel={cancelResize} />
              </Th>
            ))}
            <Th srOnly>{t("actions")}</Th>
          </HumanTableHead>
          <tbody>
            {filtered.map((job) => (
              <Tr key={job.id} onActivate={() => router.push(`/dashboard/jobs/${job.id}` as Route)}>
                <Td className="min-w-56">
                  <Link
                    href={`/dashboard/jobs/${job.id}` as Route}
                    className="group block rounded-[var(--radius-btn)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-near-ink"
                  >
                    <JobIdentity
                      title={job.title}
                      department={job.department}
                      location={job.location}
                    />
                    {job.clientName && !isColumnVisible("client") ? (
                      <span className="mt-1 block text-[12px] text-soft-ink">{t("client", { name: job.clientName })}</span>
                    ) : null}
                  </Link>
                </Td>
                {visibleColumnKeys.map((column) => {
                  switch (column) {
                    case "created":
                      return <Td key={column} style={columnStyle(column)} className="whitespace-nowrap text-[13.5px] text-near-ink"><ShortDate value={job.createdAt} /></Td>;
                    case "updated":
                      return <Td key={column} style={columnStyle(column)} className="whitespace-nowrap text-[13.5px] text-near-ink"><ShortDate value={job.updatedAt} /></Td>;
                    case "client":
                      return <Td key={column} style={columnStyle(column)} className="text-[13px] text-soft-ink">{job.clientName ?? "—"}</Td>;
                    case "department":
                      return <Td key={column} style={columnStyle(column)} className="text-[13px] text-soft-ink">{job.department ?? "—"}</Td>;
                    case "location":
                      return <Td key={column} style={columnStyle(column)} className="text-[13px] text-soft-ink">{job.location ?? "—"}</Td>;
                    case "workplace":
                      return <Td key={column} style={columnStyle(column)} className="text-[13px] text-soft-ink">{labels.workplaceType(job.workplaceType)}</Td>;
                    case "type":
                      return <Td key={column} style={columnStyle(column)} className="whitespace-nowrap text-[13px] text-soft-ink">{labels.employmentType(job.employmentType)}</Td>;
                    case "recruiters":
                      return <Td key={column} style={columnStyle(column)} className="text-[13px] text-soft-ink">{job.recruiterNames.length ? job.recruiterNames.join(", ") : t("unassigned")}</Td>;
                    case "pendingCandidates":
                      return <Td key={column} style={columnStyle(column)} className="whitespace-nowrap">
                        {job.activeApplicants > 0 ? (
                          <Link href={`/dashboard/pipeline?jobId=${job.id}` as Route} className="text-[13.5px] font-medium text-near-ink underline decoration-hairline decoration-2 underline-offset-4 hover:decoration-near-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-near-ink">
                            {t("active", { count: job.activeApplicants })}
                          </Link>
                        ) : <span className="text-[13.5px] text-quiet-mist">{t("nonePending")}</span>}
                        {job.newApplicants > 0 ? <span className="ml-2 text-[11.5px] font-medium text-success-olive">{t("newCandidates", { count: job.newApplicants })}</span> : null}
                      </Td>;
                    case "candidates":
                      return <Td key={column} style={columnStyle(column)}>
                        <span className="inline-flex items-center rounded-full bg-card-inset px-2.5 py-1 text-[12px] font-medium tabular-nums text-near-ink" title={t("candidateCounts", { total: job.applicants, active: job.activeApplicants })}>
                          {job.activeApplicants}/{job.applicants}<span className="sr-only">{t("candidatesActive")}</span>
                        </span>
                      </Td>;
                    case "hires":
                      return <Td key={column} style={columnStyle(column)} className="whitespace-nowrap text-[13px] tabular-nums text-soft-ink">{t("hires", { hired: job.hiredApplicants, openings: job.openings })}</Td>;
                    case "status":
                      return <Td key={column} style={columnStyle(column)}><JobStatusBadge status={job.status} /></Td>;
                    default:
                      return null;
                  }
                })}
                <Td className="w-12 text-right">
                  <JobActionsMenu
                    jobId={job.id}
                    slug={job.slug}
                    jobTitle={job.title}
                    status={job.status}
                    boardBase={boardBase}
                    activeApplications={job.activeApplicants}
                    permissions={permissions}
                  />
                </Td>
              </Tr>
            ))}
          </tbody>
        </HumanTable>
      ) : (
        <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
          <Search className="size-5 text-quiet-mist" />
          <p className="text-sm text-soft-ink">{t("noMatches")}</p>
          {filtersActive ? (
            <Button variant="outline" size="sm" onClick={clearFilters}>
              {t("clearFilters")}
            </Button>
          ) : null}
        </div>
      )}
    </Card>
  );
}
