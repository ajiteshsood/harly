import type { Metadata } from "next";

import { PublicApplyPage } from "@/features/applications/PublicApplyPage";
import { getPublicJobDetail } from "@/features/jobs/data";
import { redirectRootWorkspaceBoard } from "@/lib/public-urls";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ workspaceSlug: string; jobSlug: string }>;
}): Promise<Metadata> {
  const { workspaceSlug, jobSlug } = await params;
  const detail = await getPublicJobDetail({ workspaceSlug, jobSlug });
  if (!detail) return { robots: { index: false, follow: true } };

  return {
    title: `${detail.job.title} – ${detail.workspace.name}`,
    robots: { index: false, follow: true },
    icons: {
      icon: detail.config.seo.faviconUrl ?? detail.workspace.logoUrl ?? "/favicon.svg",
    },
  };
}

export default async function BoardApplyPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string; jobSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { workspaceSlug, jobSlug } = await params;
  await redirectRootWorkspaceBoard(workspaceSlug, ["apply", jobSlug], await searchParams);
  return (
    <PublicApplyPage
      workspaceSlug={workspaceSlug}
      jobSlug={jobSlug}
      boardRoot={`/board/${workspaceSlug}`}
      legalBasePath={`/board/${workspaceSlug}/legal`}
    />
  );
}
