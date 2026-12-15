import "server-only";

import type { PlatformPublisher, PublishResult } from "./types";
import { prisma } from "@/src/shared/db";
import type { Prisma, PublishingJobStatus } from "@/prisma/generated/client";

export const facebookPublisher: PlatformPublisher = {
  platform: "facebook",
  async publish({ page, job, log }): Promise<PublishResult> {
    await log("Opening Facebook home for publishing workflow.");
    await page.goto("https://www.facebook.com/", { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForTimeout(2000);

    const url = page.url();
    if (/facebook\.com\/(login|checkpoint|recover|cookie)/i.test(url)) {
      return { status: "failed", message: `Facebook session is not active (landed on ${url}). Reconnect/verify account, then retry.` };
    }

    // Best-effort open composer. Facebook UI varies; we do not guess final publish.
    const composerSelectors = [
      '[role="button"][aria-label*="What\'s on your mind" i]',
      '[role="button"][aria-label*="Create a post" i]',
      '[aria-label="Create a post"]',
      'div[role="button"] span:has-text("What\'s on your mind")',
    ];
    let opened = false;
    for (const sel of composerSelectors) {
      const loc = page.locator(sel).first();
      if (await loc.count()) {
        await loc.click({ timeout: 5000 }).catch(() => {});
        opened = true;
        break;
      }
    }
    if (!opened) {
      // fallback: try profile page composer entry
      await page.goto("https://www.facebook.com/me", { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
      await page.waitForTimeout(1500);
      for (const sel of composerSelectors) {
        const loc = page.locator(sel).first();
        if (await loc.count()) { await loc.click({ timeout: 5000 }).catch(() => {}); opened = true; break; }
      }
    }

    if (!opened) {
      return { status: "action_required", message: "Could not safely locate Facebook composer automatically. Manual action required: open composer, paste content/media, and publish manually. No content was published." };
    }

    await page.waitForTimeout(1500);

    // Fill text if an editor is present.
    const text = [job.title ? `${job.title}\n\n` : "", job.content].join("").trim();
    const editor = page.locator('[role="textbox"][contenteditable="true"], div[contenteditable="true"][role="textbox"]').first();
    if (await editor.count()) {
      await editor.click({ timeout: 5000 }).catch(() => {});
      await page.keyboard.insertText(text).catch(async () => {
        await editor.fill(text).catch(() => {});
      });
      await log("Filled post text into Facebook composer.");
    } else {
      await log("Composer opened but editable text field was not confidently detected; manual paste required.", { url: page.url() } as Prisma.InputJsonValue);
    }

    // Media: do not auto-upload blindly if selectors uncertain; provide safe manual path.
    if (job.media.length > 0) {
      // Try to attach via file chooser if a photo/video button exists.
      const photoBtn = page.locator('[aria-label="Photo/video"], [aria-label="Photo/Video"]').first();
      if (await photoBtn.count()) {
        try {
          const [chooser] = await Promise.all([
            page.waitForEvent("filechooser", { timeout: 5000 }),
            photoBtn.click({ timeout: 5000 }),
          ]);
          const paths = job.media.map((m) => m.url).filter((p) => !!p);
          // urls are local proxy paths like /api/media/:id; not filesystem paths.
          // We cannot safely map to local files here without storage lookup; require manual attach.
          void paths;
          await chooser.setFiles([]).catch(() => {});
        } catch {
          // ignore
        }
      }
      return {
        status: "action_required",
        message: "Composer prepared. Media attachment/publish requires explicit manual confirmation in the opened browser (automated media-to-Facebook mapping is not safely confirmed). No content was published.",
      };
    }

    // Text-only: require explicit manual confirmation before final publish click.
    return {
      status: "action_required",
      message: "Facebook composer is prepared with your text. Review it and click Post manually in the opened browser if you choose. Social Studio did NOT click Publish. After manual publish, use Refresh status / record result.",
    };
  },

  async recordResult(jobId: string, result: { status: PublishingJobStatus; externalPostId?: string; publishUrl?: string; errorMessage?: string }): Promise<void> {
    // Record the publishing result back to the database
    await prisma.publishingJob.update({
      where: { id: jobId },
      data: {
        status: result.status,
        externalPostId: result.externalPostId,
        publishUrl: result.publishUrl,
        errorMessage: result.errorMessage,
        completedAt: new Date(),
      },
    });
    await prisma.publishingLog.create({
      data: {
        jobId,
        level: "info",
        message: `Recorded ${result.status} result for job ${jobId}`,
      },
    });
  },
};
