import { revalidatePath } from "next/cache";
import { prisma } from "@/src/shared/db";
import { getSession } from "@/src/modules/auth/server/session";

type RouteContext = { params: Promise<{ jobId: string }> };

function json(body: { success: boolean; error?: string; message?: string; jobId?: string; status?: string }, status: number) {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const session = await getSession();
    if (!session) {
      return json({ success: false, error: "Unauthorized." }, 401);
    }

    const { jobId } = await context.params;
    if (!jobId) {
      return json({ success: false, error: "Missing job id." }, 400);
    }

    const contentType = request.headers.get("content-type") || "";
    let confirm = new URL(request.url).searchParams.get("confirm");
    if (!confirm && contentType.includes("application/json")) {
      const body = (await request.json().catch(() => null)) as { confirm?: unknown } | null;
      if (typeof body?.confirm === "string") confirm = body.confirm;
      if (body?.confirm === true) confirm = "yes";
    } else if (!confirm && (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data"))) {
      const form = await request.formData().catch(() => null);
      const value = form?.get("confirm");
      if (typeof value === "string") confirm = value;
    }
    if (confirm !== "yes") {
      return json({ success: false, error: "Explicit publishing approval is required." }, 400);
    }

    const user = await prisma.user.findUnique({
      where: { email: session.email.toLowerCase() },
      select: { id: true },
    });
    if (!user) {
      return json({ success: false, error: "Unauthorized." }, 401);
    }

    const job = await prisma.publishingJob.findFirst({
      where: { id: jobId, post: { authorId: user.id } },
      select: { id: true, status: true, attempts: true, maxAttempts: true },
    });
    if (!job) {
      return json({ success: false, error: "Publishing job not found." }, 404);
    }

    if (job.status === "published") {
      return json({ success: false, error: "Published jobs cannot be queued again." }, 409);
    }
    if (job.status === "publishing") {
      return json({ success: false, error: "Publishing job is already running." }, 409);
    }
    if (job.status === "pending") {
      return json({ success: true, jobId: job.id, status: "pending", message: "Publishing job is already queued." }, 200);
    }
    if (job.attempts >= job.maxAttempts) {
      return json({ success: false, error: "Retry limit reached for this publishing job." }, 409);
    }

    const updated = await prisma.publishingJob.updateMany({
      where: {
        id: job.id,
        status: { in: ["scheduled", "action_required", "failed"] },
      },
      data: {
        status: "pending",
        errorMessage: null,
        startedAt: null,
        completedAt: null,
      },
    });
    if (updated.count !== 1) {
      return json({ success: false, error: "Publishing job could not be queued." }, 409);
    }

    await prisma.publishingLog.create({
      data: { jobId: job.id, level: "info", message: "Publishing job queued by authenticated owner for local agent pickup." },
    }).catch(() => {});

    revalidatePath("/publishing");
    revalidatePath("/");

    return json({
      success: true,
      jobId: job.id,
      status: "pending",
      message: "Publishing job queued. Local agent can pick it up when available.",
    }, 200);
  } catch (error) {
    console.error("Publish trigger error:", error);
    return json({ success: false, error: "Could not queue publishing job." }, 500);
  }
};