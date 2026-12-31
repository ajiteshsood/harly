import { NextResponse, type NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { candidateFiles, db } from "@harly/db";

import { getWorkspaceContextOrNull } from "@/features/workspaces/context";
import {
  PORTAL_SESSION_COOKIE,
  resolvePortalSession,
} from "@/lib/portal-auth";
import { requireCandidatePermission } from "@/features/workspaces/permissions-server";
import { storage } from "@/lib/storage";
import { findCandidateFileForKey } from "@/lib/resume/find-candidate-file";
import { resumeKeyFromUrl } from "@/lib/resume/storage-key";
import { cookies } from "next/headers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CONTENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

function contentTypeFor(key: string) {
  const extension = key.split(".").pop()?.toLowerCase() ?? "";
  return CONTENT_TYPES[extension] ?? "application/octet-stream";
}

export async function GET(request: NextRequest) {
  const requested = request.nextUrl.searchParams.get("key");
  const requestedFileId = request.nextUrl.searchParams.get("fileId");
  const context = await getWorkspaceContextOrNull();
  const token = (await cookies()).get(PORTAL_SESSION_COOKIE)?.value;
  const portal = token ? await resolvePortalSession(token) : null;

  let key: string | null = null;
  let workspaceId: string | null = null;

  if (requestedFileId) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestedFileId)) {
      return new NextResponse("Not found", { status: 404 });
    }
    workspaceId = context?.organization.id ?? portal?.workspaceId ?? null;
    if (!workspaceId) return new NextResponse("Not found", { status: 404 });
    const [candidateFile] = await db
      .select({ fileUrl: candidateFiles.fileUrl })
      .from(candidateFiles)
      .where(
        and(
          eq(candidateFiles.id, requestedFileId),
          eq(candidateFiles.workspaceId, workspaceId),
        ),
      )
      .limit(1);
    key = candidateFile ? resumeKeyFromUrl(candidateFile.fileUrl) : null;
  } else {
    key = requested ? resumeKeyFromUrl(requested) : null;
    const keyWorkspaceId = key?.match(/^workspaces\/([^/]+)\/resumes\//)?.[1] ?? null;
    workspaceId = keyWorkspaceId ?? context?.organization.id ?? portal?.workspaceId ?? null;
    if (
      keyWorkspaceId &&
      context?.organization.id !== keyWorkspaceId &&
      portal?.workspaceId !== keyWorkspaceId
    ) {
      return new NextResponse("Not found", { status: 404 });
    }
  }

  if (!key || !workspaceId) return new NextResponse("Not found", { status: 404 });
  const file = await findCandidateFileForKey(workspaceId, key);
  let allowed = false;

  if (file && context?.organization.id === workspaceId) {
    try {
      await requireCandidatePermission("candidates:view", file.candidateId);
      allowed = true;
    } catch {
      // Keep the response indistinguishable from a missing file. This
      // prevents a scoped recruiter from probing candidate file keys.
    }
  }

  if (!allowed && file && portal?.workspaceId === workspaceId) {
    allowed = file.candidateId === portal.candidateId;
  }

  if (!allowed) return new NextResponse("Not found", { status: 404 });

  try {
    const file = await storage.read(key);
    return new NextResponse(new Uint8Array(file), {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Type": contentTypeFor(key),
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
