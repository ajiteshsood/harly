"use client";

import { Download, FileText } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PdfViewer } from "@/features/candidates/PdfViewer";
import { DocxViewer } from "@/features/candidates/DocxViewer";

export type CandidateResumePreview = {
  fileId: string;
  fileName: string;
  fileType: string | null;
};

export function CandidateResumePreviewDialog({
  resume,
  open,
  onOpenChange,
}: {
  resume: CandidateResumePreview | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("features.candidates.resumePreview");
  if (!resume) return null;

  const fileUrl = `/api/storage/file?fileId=${encodeURIComponent(resume.fileId)}`;
  const extension = resume.fileName.split(".").pop()?.toLowerCase() ?? "";
  const type = (resume.fileType ?? "").toLowerCase();
  const isPdf = type.includes("pdf") || extension === "pdf";
  const isDocx = type.includes("wordprocessingml") || extension === "docx";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="full"
        className="flex h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)] flex-col gap-3 overflow-hidden p-3 sm:h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-2rem)] sm:p-5"
      >
        <DialogHeader className="shrink-0 pr-10">
          <DialogTitle className="truncate">{resume.fileName}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-hidden">
          {isPdf ? (
            <PdfViewer fileUrl={fileUrl} fileName={resume.fileName} className="h-full" />
          ) : isDocx ? (
            <DocxViewer fileUrl={fileUrl} className="h-full max-h-full" />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-muted/30 p-8 text-center">
              <FileText className="size-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">{t("unsupported")}</p>
              <Button asChild>
                <a href={fileUrl} download={resume.fileName}>
                  <Download className="size-4" />
                  {t("download")}
                </a>
              </Button>
            </div>
          )}
        </div>
        {!isPdf ? (
          <div className="flex shrink-0 justify-end">
            <Button asChild variant="outline" size="sm">
              <a href={fileUrl} download={resume.fileName}>
                <Download className="size-4" />
                {t("download")}
              </a>
            </Button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
