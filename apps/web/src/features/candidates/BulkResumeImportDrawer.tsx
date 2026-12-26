"use client";

import { useId, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { FileUp, Loader2, Trash2, UserPlus } from "lucide-react";
import { toast } from "@/lib/notification-island/toast";

import {
  attachCandidateFile,
  createCandidate,
  discardCandidateResumeUpload,
  previewCandidateResume,
} from "@/features/candidates/actions";
import { addToPoolAction } from "@/features/pool/actions";
import { uploadCandidateResume } from "@/features/candidates/resume-upload-client";
import { getResumeFileValidationError } from "@/lib/storage-validation";
import type { ImportJobOption } from "@/features/candidates/import/ImportCandidatesDrawer";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { DrawerLayout } from "@/features/candidates/DrawerLayout";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetClose, SheetTrigger } from "@/components/ui/sheet";

const NO_JOB = "__none__";

type ResumeRow = {
  id: string;
  fileName: string;
  fileUrl: string;
  fileType: string;
  fileSize: number;
  contentHash: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  linkedinUrl: string;
  githubUrl: string;
  websiteUrl: string;
  warning?: string;
  error?: string;
  /** True only after the resume is confirmed attached to its candidate. */
  resumeAttached?: boolean;
  candidateId?: string;
  needsPool?: boolean;
  poolAdded?: boolean;
  status: "ready" | "created";
};

export function BulkResumeImportDrawer({
  workspaceId,
  jobs,
}: {
  workspaceId: string;
  jobs: ImportJobOption[];
}) {
  const t = useTranslations("candidates.bulkResumeImport");
  const tStorage = useTranslations("labels.storageValidation");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ResumeRow[]>([]);
  const [jobId, setJobId] = useState(NO_JOB);
  const [isParsing, setIsParsing] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [parseError, setParseError] = useState<string | null>(null);

  function reset() {
    // Also clean up uploads whose candidate was created but whose attachment failed.
    // Attached files are protected again by the server-side discard action.
    const pendingUploads = rows.filter((row) => !row.resumeAttached);
    for (const row of pendingUploads) {
      void discardCandidateResumeUpload({ workspaceId, fileUrl: row.fileUrl });
    }
    setRows([]);
    setJobId(NO_JOB);
    setParseError(null);
    setIsParsing(false);
  }

  async function addFiles(files: File[]) {
    setParseError(null);
    setIsParsing(true);
    let added = 0;
    for (const file of files) {
      let uploadedFileUrl: string | undefined;
      if (/\.doc$/i.test(file.name)) {
        setParseError((current) => [current, `${file.name}: ${t("legacyDocUnsupported")}`].filter(Boolean).join("\n"));
        continue;
      }
      const invalid = getResumeFileValidationError(file, tStorage);
      if (invalid) {
        setParseError(`${file.name}: ${invalid}`);
        continue;
      }
      try {
        const uploaded = await uploadCandidateResume(file);
        uploadedFileUrl = uploaded.fileUrl;
        const parsed = await previewCandidateResume({
          workspaceId,
          fileName: uploaded.fileName,
          fileUrl: uploaded.fileUrl,
          fileType: uploaded.fileType,
          fileSize: uploaded.fileSize,
        });
        if (!parsed.success || !parsed.fields || !parsed.file) {
          await discardCandidateResumeUpload({ workspaceId, fileUrl: uploaded.fileUrl });
          setParseError((current) => [current, `${file.name}: ${parsed.error ?? t("parseFailed")}`].filter(Boolean).join("\n"));
          continue;
        }
        const fields = parsed.fields;
        setRows((current) => [...current, {
          id: crypto.randomUUID(),
          fileName: parsed.file!.fileName,
          fileUrl: parsed.file!.fileUrl,
          fileType: parsed.file!.fileType,
          fileSize: parsed.file!.fileSize,
          contentHash: uploaded.contentHash,
          firstName: fields.firstName ?? "",
          lastName: fields.lastName ?? "",
          email: fields.email ?? "",
          phone: fields.phone ?? "",
          address: fields.location ?? "",
          linkedinUrl: fields.linkedinUrl ?? "",
          githubUrl: fields.githubUrl ?? "",
          websiteUrl: fields.websiteUrl ?? "",
          warning: parsed.warning,
          status: "ready",
        }]);
        added += 1;
      } catch (error) {
        if (uploadedFileUrl) {
          await discardCandidateResumeUpload({ workspaceId, fileUrl: uploadedFileUrl });
        }
        setParseError((current) => [current, `${file.name}: ${error instanceof Error ? error.message : t("parseFailed")}`].filter(Boolean).join("\n"));
      }
    }
    setIsParsing(false);
    if (added > 0) toast.success(t("parsedCount", { count: added }));
  }

  function updateRow(id: string, field: keyof Pick<ResumeRow, "firstName" | "lastName" | "email" | "phone" | "address" | "linkedinUrl" | "githubUrl" | "websiteUrl">, value: string) {
    setRows((current) => current.map((row) => row.id === id ? { ...row, [field]: value, error: undefined } : row));
  }

  async function retryRecovery(row: ResumeRow) {
    if (!row.candidateId) return;
    let poolAdded = row.poolAdded ?? !row.needsPool;
    let resumeAttached = row.resumeAttached ?? false;
    let error: string | undefined;

    if (row.needsPool && !poolAdded) {
      try {
        const pooled = await addToPoolAction({ candidateId: row.candidateId, source: "imported" });
        poolAdded = pooled.success || pooled.code === "already_in_pool";
        if (!poolAdded) error = pooled.error ?? t("createFailed");
      } catch {
        error = t("createFailed");
      }
    }

    if (!resumeAttached) {
      try {
        const attached = await attachCandidateFile({
          candidateId: row.candidateId,
          workspaceId,
          fileName: row.fileName,
          fileUrl: row.fileUrl,
          fileType: row.fileType,
          fileSize: row.fileSize,
          contentHash: row.contentHash,
        });
        resumeAttached = attached.success;
        if (!attached.success) error = t("resumeAttachFailed");
      } catch {
        error = t("resumeAttachFailed");
      }
    }

    setRows((current) => current.map((item) => item.id === row.id
      ? { ...item, poolAdded, resumeAttached, error: error ?? undefined }
      : item));
    if (!error) toast.success(t("recoveryComplete"));
    router.refresh();
  }

  function createAll() {
    const ready = rows.filter((row) => row.status === "ready");
    if (ready.length === 0) return;
    startTransition(async () => {
      let created = 0;
      let failed = 0;
      for (const row of ready) {
        // Incomplete rows stay in the drawer for correction; they do not block
        // valid candidates elsewhere in the batch.
        if (!row.firstName.trim() || !row.lastName.trim() || !row.email.trim()) {
          setRows((current) => current.map((item) => item.id === row.id
            ? { ...item, error: t("requiredFields", { file: item.fileName }) }
            : item));
          continue;
        }

        const result = await createCandidate({
          workspaceId,
          firstName: row.firstName,
          lastName: row.lastName,
          email: row.email,
          phone: row.phone,
          address: row.address,
          headline: "",
          linkedinUrl: row.linkedinUrl,
          githubUrl: row.githubUrl,
          websiteUrl: row.websiteUrl,
          applyToJobId: jobId === NO_JOB ? undefined : jobId,
        });
        if (!result.success || !result.candidateId) {
          failed += 1;
          setRows((current) => current.map((item) => item.id === row.id
            ? { ...item, error: result.error ?? t("createFailed") }
            : item));
          continue;
        }

        let poolError: string | undefined;
        if (jobId === NO_JOB) {
          try {
            const pooled = await addToPoolAction({
              candidateId: result.candidateId,
              source: "imported",
            });
            if (!pooled.success && pooled.code !== "already_in_pool") poolError = pooled.error ?? t("createFailed");
          } catch {
            poolError = t("createFailed");
          }
        }

        let resumeAttached = false;
        let attachmentError: string | undefined;
        try {
          const attached = await attachCandidateFile({
            candidateId: result.candidateId,
            workspaceId,
            fileName: row.fileName,
            fileUrl: row.fileUrl,
            fileType: row.fileType,
            fileSize: row.fileSize,
            contentHash: row.contentHash,
          });
          resumeAttached = attached.success;
          if (!attached.success) attachmentError = t("resumeAttachFailed");
        } catch {
          attachmentError = t("resumeAttachFailed");
        }
        setRows((current) => current.map((item) => item.id === row.id ? {
          ...item,
          status: "created",
          candidateId: result.candidateId,
          needsPool: jobId === NO_JOB,
          poolAdded: jobId !== NO_JOB || !poolError,
          resumeAttached,
          error: poolError ?? attachmentError,
        } : item));
        created += 1;
      }
      if (created > 0) toast.success(t("createdCount", { count: created }));
      setParseError(failed > 0 ? t("createFailed") : null);
      router.refresh();
    });
  }

  const eligibleCount = rows.filter((row) => row.status === "ready" && row.firstName.trim() && row.lastName.trim() && row.email.trim()).length;
  const completedCount = rows.filter((row) => row.status === "created" && !row.error && row.resumeAttached && (!row.needsPool || row.poolAdded)).length;
  const needsAttentionCount = rows.filter((row) => row.status === "ready" && (!row.firstName.trim() || !row.lastName.trim() || !row.email.trim() || Boolean(row.error))).length
    + rows.filter((row) => row.status === "created" && Boolean(row.error)).length;
  const visibleRows = rows
    .filter((row) => row.status === "ready" || Boolean(row.error))
    .sort((a, b) => {
      const aNeedsAttention = Boolean(a.error) || !a.firstName.trim() || !a.lastName.trim() || !a.email.trim();
      const bNeedsAttention = Boolean(b.error) || !b.firstName.trim() || !b.lastName.trim() || !b.email.trim();
      return Number(bNeedsAttention) - Number(aNeedsAttention);
    });
  const hasUnfinishedRecovery = rows.some((row) => row.status === "created" && ((!row.resumeAttached) || (row.needsPool && !row.poolAdded)));

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        // Prevent Escape, backdrop clicks, or other close requests from cleaning
        // up files while parsing or candidate creation is still in progress.
        if (!next && (isPending || isParsing || hasUnfinishedRecovery)) {
          if (hasUnfinishedRecovery) toast.warning(t("retryRecovery"));
          return;
        }
        setOpen(next);
        if (!next) reset();
      }}
    >
      <SheetTrigger asChild>
        <Button variant="outline">
          <FileUp className="size-4" />
          {t("button")}
        </Button>
      </SheetTrigger>
      <DrawerLayout
        title={t("title")}
        description={t("description")}
        footer={
          <>
            <SheetClose asChild>
              <Button variant="outline" disabled={isPending || isParsing || hasUnfinishedRecovery}>{t("close")}</Button>
            </SheetClose>
            <Button type="button" onClick={createAll} disabled={isPending || isParsing || eligibleCount === 0}>
              {isPending ? <><Loader2 className="size-4 animate-spin" />{t("creating")}</> : <><UserPlus className="size-4" />{t("createCount", { count: eligibleCount })}</>}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="bulk-resume-files">{t("chooseFiles")}</Label>
            <Input
              id="bulk-resume-files"
              type="file"
              multiple
              accept=".pdf,.docx,.txt,.json"
              disabled={isParsing || isPending}
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                event.target.value = "";
                if (files.length > 0) void addFiles(files);
              }}
            />
            <p className="text-xs text-muted-foreground">{t("fileHint")}</p>
          </div>

          {jobs.length > 0 ? (
            <div className="space-y-1.5">
              <Label htmlFor="bulk-resume-job">{t("addToJob")}</Label>
              <Select value={jobId} onValueChange={setJobId} disabled={isPending || isParsing}>
                <SelectTrigger id="bulk-resume-job" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_JOB}>{t("noJob")}</SelectItem>
                  {jobs.map((job) => <SelectItem key={job.id} value={job.id}>{job.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          {isParsing ? <p className="text-sm text-muted-foreground">{t("parsing")}</p> : null}
          {rows.length > 0 ? (
            <div className="rounded-lg bg-muted/50 px-3 py-2 text-sm" aria-live="polite">
              {t("batchSummary", { created: completedCount, review: needsAttentionCount, ready: eligibleCount })}
            </div>
          ) : null}
          {parseError ? <Callout tone="warning"><span className="whitespace-pre-line">{parseError}</span></Callout> : null}

          {visibleRows.map((row) => (
            <div key={row.id} className="space-y-3 rounded-lg border p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{row.fileName}</p>
                  <p className="text-xs text-muted-foreground">{row.status === "created" ? t("created") : t("reviewExtracted")}</p>
                </div>
                {row.status === "ready" && !row.resumeAttached ? (
                  <Button type="button" variant="ghost" size="icon" aria-label={t("remove")} disabled={isPending || isParsing} onClick={() => {
                    void discardCandidateResumeUpload({ workspaceId, fileUrl: row.fileUrl });
                    setRows((current) => current.filter((item) => item.id !== row.id));
                  }}>
                    <Trash2 className="size-4" />
                  </Button>
                ) : null}
              </div>
              {row.warning ? <p className="text-xs text-muted-foreground">{row.warning}</p> : null}
              {row.error ? <Callout tone="warning">{row.error}</Callout> : null}
              {row.status === "created" && row.error ? (
                <Button type="button" variant="outline" size="sm" disabled={isPending || isParsing} onClick={() => startTransition(() => retryRecovery(row))}>
                  {t("retryRecovery")}
                </Button>
              ) : null}
              <div className="grid grid-cols-2 gap-2">
                <Field label={t("firstName")} value={row.firstName} disabled={row.status === "created" || isPending} onChange={(v) => updateRow(row.id, "firstName", v)} />
                <Field label={t("lastName")} value={row.lastName} disabled={row.status === "created" || isPending} onChange={(v) => updateRow(row.id, "lastName", v)} />
              </div>
              <Field label={t("email")} value={row.email} disabled={row.status === "created" || isPending} onChange={(v) => updateRow(row.id, "email", v)} />
              <div className="grid grid-cols-2 gap-2">
                <Field label={t("phone")} value={row.phone} disabled={row.status === "created" || isPending} onChange={(v) => updateRow(row.id, "phone", v)} />
                <Field label={t("location")} value={row.address} disabled={row.status === "created" || isPending} onChange={(v) => updateRow(row.id, "address", v)} />
              </div>
              <Field label="LinkedIn" value={row.linkedinUrl} disabled={row.status === "created" || isPending} onChange={(v) => updateRow(row.id, "linkedinUrl", v)} />
              <Field label="GitHub" value={row.githubUrl} disabled={row.status === "created" || isPending} onChange={(v) => updateRow(row.id, "githubUrl", v)} />
              <Field label={t("website")} value={row.websiteUrl} disabled={row.status === "created" || isPending} onChange={(v) => updateRow(row.id, "websiteUrl", v)} />
            </div>
          ))}
          {rows.length === 0 && !isParsing ? <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{t("empty")}</p> : null}
        </div>
      </DrawerLayout>
    </Sheet>
  );
}

function Field({ label, value, disabled, onChange }: { label: string; value: string; disabled: boolean; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}
