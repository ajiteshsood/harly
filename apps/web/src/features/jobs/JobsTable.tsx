"use client";

import { useMemo, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { toast } from "@/lib/notification-island/toast";
import { saveTablePreferenceAction } from "@/features/table-preferences/actions";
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
}: {
  jobs: JobRow[];
  /** Public board base of the workspace (`getPublicBoardBase`). */
  boardBase: string;
  permissions: JobActionsPermissions;
  visibleColumns: string[];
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
  const [savingColumns, setSavingColumns] = useState(false);

  async function toggleColumn(column: string, checked: boolean) {
    if (savingColumns) return;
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
      setSavingColumns(false);
    }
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
            <DropdownMenuCheckboxItem checked={isColumnVisible("created")} disabled={savingColumns} onCheckedChange={(checked) => void toggleColumn("created", checked)}>{t("created")}</DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem checked={isColumnVisible("type")} disabled={savingColumns} onCheckedChange={(checked) => void toggleColumn("type", checked)}>{t("type")}</DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem checked={isColumnVisible("pendingCandidates")} disabled={savingColumns} onCheckedChange={(checked) => void toggleColumn("pendingCandidates", checked)}>{t("pendingCandidates")}</DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem checked={isColumnVisible("candidates")} disabled={savingColumns} onCheckedChange={(checked) => void toggleColumn("candidates", checked)}>{t("candidates")}</DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem checked={isColumnVisible("status")} disabled={savingColumns} onCheckedChange={(checked) => void toggleColumn("status", checked)}>{t("status")}</DropdownMenuCheckboxItem>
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
            {isColumnVisible("created") ? <Th className="hidden md:table-cell">{t("created")}</Th> : null}
            {isColumnVisible("type") ? <Th className="hidden sm:table-cell">{t("type")}</Th> : null}
            {isColumnVisible("pendingCandidates") ? <Th>{t("pendingCandidates")}</Th> : null}
            {isColumnVisible("candidates") ? <Th className="hidden lg:table-cell">{t("candidates")}</Th> : null}
            {isColumnVisible("status") ? <Th>{t("status")}</Th> : null}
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
                    {job.clientName ? (
                      <span className="mt-1 block text-[12px] text-soft-ink">{t("client", { name: job.clientName })}</span>
                    ) : null}
                  </Link>
                </Td>
                {isColumnVisible("created") ? <Td className="hidden whitespace-nowrap text-[13.5px] text-near-ink md:table-cell">
                  <ShortDate value={job.createdAt} />
                </Td> : null}
                {isColumnVisible("type") ? <Td className="hidden whitespace-nowrap text-[13px] text-soft-ink sm:table-cell">
                  {[labels.employmentType(job.employmentType), labels.distinctWorkplace(job)]
                    .filter(Boolean)
                    .join(" · ")}
                </Td> : null}
                {isColumnVisible("pendingCandidates") ? <Td className="whitespace-nowrap">
                  {job.activeApplicants > 0 ? (
                    <Link
                      href={`/dashboard/pipeline?jobId=${job.id}` as Route}
                      className="text-[13.5px] font-medium text-near-ink underline decoration-hairline decoration-2 underline-offset-4 hover:decoration-near-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-near-ink"
                    >
                      {t("active", { count: job.activeApplicants })}
                    </Link>
                  ) : (
                    <span className="text-[13.5px] text-quiet-mist">{t("nonePending")}</span>
                  )}
                  {job.newApplicants > 0 ? (
                    <span className="ml-2 text-[11.5px] font-medium text-success-olive">
                      {t("newCandidates", { count: job.newApplicants })}
                    </span>
                  ) : null}
                </Td> : null}
                {isColumnVisible("candidates") ? <Td className="hidden lg:table-cell">
                  <span
                    className="inline-flex items-center rounded-full bg-card-inset px-2.5 py-1 text-[12px] font-medium tabular-nums text-near-ink"
                    title={t("candidateCounts", { total: job.applicants, active: job.activeApplicants })}
                  >
                    {job.activeApplicants}/{job.applicants}
                    <span className="sr-only">{t("candidatesActive")}</span>
                  </span>
                  <span className="ml-2 text-[12px] tabular-nums text-soft-ink">
                    {t("hired", { hired: job.hiredApplicants, openings: job.openings })}
                  </span>
                </Td> : null}
                {isColumnVisible("status") ? <Td>
                  <JobStatusBadge status={job.status} />
                </Td> : null}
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
