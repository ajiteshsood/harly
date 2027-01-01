import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { PublicApplyPage } from "@/features/applications/PublicApplyPage";
import { getPublicJobDetail } from "@/features/jobs/data";
import { getPublicWorkspaceSlug } from "@/lib/public-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: ApplyPageProps): Promise<Metadata> {
  const { slug } = await params;
  const workspaceSlug = await getPublicWorkspaceSlug();
  const detail = workspaceSlug
    ? await getPublicJobDetail({ jobSlug: slug, workspaceSlug })
    : null;
  if (!detail) return { robots: { index: false, follow: true } };

  return {
    title: `${detail.job.title} – ${detail.workspace.name}`,
    robots: { index: false, follow: true },
    icons: {
      icon: detail.config.seo.faviconUrl ?? detail.workspace.logoUrl ?? "/favicon.svg",
    },
  };
}

type ApplyPageProps = {
  params: Promise<{ slug: string }>;
};

/** Site-root entry to the hosted application page (the public workspace's own domain). */
export default async function ApplyPage({ params }: ApplyPageProps) {
  const { slug } = await params;
  const workspaceSlug = await getPublicWorkspaceSlug();
  if (!workspaceSlug) notFound();

  return (
    <PublicApplyPage workspaceSlug={workspaceSlug} jobSlug={slug} boardRoot="/" />
  );
}
