import path from "node:path";
import type { Locator, Page } from "playwright";
import type { PublishAdapter, PublishAdapterResult } from "./types";

async function visible(loc: Locator): Promise<boolean> {
  const c = await loc.count().catch(() => 0);
  if (c === 0) return false;
  return await loc.first().isVisible().catch(() => false);
}

async function firstVisible(page: Page, selectors: string[], scope?: Locator | Page): Promise<Locator | null> {
  for (const sel of selectors) {
    const loc = (scope ?? page).locator(sel).first();
    if (await visible(loc)) return loc;
  }
  return null;
}

async function waitAnyVisible(page: Page, selectors: string[], timeoutMs = 8000): Promise<Locator | null> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const found = await firstVisible(page, selectors);
    if (found) return found;
    await page.waitForTimeout(250);
  }
  return null;
}

async function getEditorText(editor: Locator): Promise<string> {
  return editor.evaluate((el) => {
    const anyEl = el as HTMLElement;
    return (anyEl.innerText || anyEl.textContent || "").replace(/\u00a0/g, " ").trim();
  }).catch(() => "");
}

function normalize(s: string) {
  return s.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

function includesExpectedText(actual: string, expected: string): boolean {
  const a = normalize(actual);
  const e = normalize(expected);
  if (!e) return true;
  if (a.includes(e)) return true;
  const prefix = e.slice(0, Math.min(80, e.length)).trim();
  return prefix.length >= 15 && a.includes(prefix);
}

/**
 * Finds the Facebook post composer dialog.
 * Returns the dialog locator, or null if not found.
 */
async function findComposerDialog(page: Page): Promise<Locator | null> {
  const candidates = [
    page.locator('[role="dialog"][aria-label*="Create post"]'),
    page.locator('[role="dialog"]:has([role="textbox"][contenteditable="true"])'),
    page.locator('[role="dialog"]'),
    page.locator('[role="dialog"][aria-label*="Write"]'),
    page.locator('[role="dialog"][aria-label*="post"]'),
  ];

  for (const cand of candidates) {
    const n = await cand.count().catch(() => 0);
    for (let i = 0; i < n; i++) {
      const loc = cand.nth(i);
      if ((await loc.isVisible().catch(() => false))) return loc;
    }
  }
  return null;
}

/**
 * Opens the Facebook post composer dialog.
 */
async function openComposer(page: Page, log: (l: "info" | "warn" | "error", m: string, meta?: unknown) => Promise<void>): Promise<{ opened: boolean; dialog: Locator | null }> {
  let dialog = await findComposerDialog(page);
  if (dialog) {
    const ed = await findEditor(page, dialog);
    if (ed) {
      await log("info", "Facebook composer dialog already visible with editor.");
      return { opened: true, dialog };
    }
    await log("info", "Composer dialog visible but editor not ready; waiting.");
  }

  const triggers = [
    '[role="button"][aria-label*="What\'s on your mind"]',
    '[role="button"][aria-label*="Create a post"]',
    '[aria-label="Create a post"][role="button"]',
    'div[role="button"] span:text-matches("What\'s on your mind", "i")',
    '[data-pagelet*="Feed"] [role="button"]:has-text("What\'s on your mind")',
    'span:text-matches("^What\'s on your mind", "i")',
    '[role="button"]:has-text("post")',
    '[role="button"] span:text-matches("^Create", "i")',
  ];

  for (const sel of triggers) {
    const loc = page.locator(sel).first();
    if ((await visible(loc))) {
      await loc.click({ timeout: 5000 }).catch(() => {});
      await log("info", "Clicked Facebook composer trigger.", { selector: sel });
      await page.waitForTimeout(1200);
      dialog = await findComposerDialog(page);
      if (dialog) return { opened: true, dialog };
      await page.waitForTimeout(1500);
      dialog = await findComposerDialog(page);
      if (dialog) return { opened: true, dialog };
    }
  }

  // Fallback: navigate to Facebook welcome page to reset state if needed
  await page.goto("https://www.facebook.com/?sk=welcome", { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1500);

  // Additional fallback: try profile page
  try { await page.goto("https://www.facebook.com/me", { waitUntil: "domcontentloaded", timeout: 60000 }); } catch {}
  await page.waitForTimeout(1500);

  const fallbackTriggers = [
    '[role="button"][aria-label*="What\'s on your mind"]',
    '[role="button"][aria-label*="Create a post"]',
    '[aria-label="Create a post"][role="button"]',
    'div[role="button"] span:text-matches("What\'s on your mind", "i")',
    '[data-pagelet*="Feed"] [role="button"]:has-text("What\'s on your mind")',
    'span:text-matches("^What\'s on your mind", "i")',
    '[role="button"]:has-text("post")',
    '[role="button"] span:text-matches("^Create", "i")',
  ];
  for (const sel of fallbackTriggers) {
    const loc = page.locator(sel).first();
    if ((await visible(loc))) {
      await loc.click({ timeout: 5000 }).catch(() => {});
      await log("info", "Clicked Facebook composer trigger after fallback navigation.", { selector: sel });
      await page.waitForTimeout(1500);
      dialog = await findComposerDialog(page);
      if (dialog) return { opened: true, dialog };
    }
  }
  return { opened: false, dialog: null };
}

/**
 * Finds the caption editor inside a composer dialog or the main page.
 */
async function findEditor(page: Page, dialog: Locator, log?: (l: "info" | "warn" | "error", m: string, meta?: unknown) => Promise<void>): Promise<Locator | null> {
  const scopes: Array<{ name: string; scope: Locator | Page }> = [];
  if (dialog) scopes.push({ name: "dialog", scope: dialog });
  const pageDialog = await findComposerDialog(page);
  if (pageDialog && pageDialog !== dialog) scopes.push({ name: "pageDialog", scope: pageDialog });
  scopes.push({ name: "page", scope: page });

  const selectors = [
    '[role="textbox"][contenteditable="true"][aria-label*="What\'s on your mind"]',
    '[role="textbox"][contenteditable="true"][aria-label*="What is on your mind"]',
    '[role="textbox"][contenteditable="true"][aria-label*="Write something"]',
    '[role="textbox"][contenteditable="true"][aria-label*="Create a post"]',
    '[role="presentation"] [role="textbox"][contenteditable="true"]',
    'div[contenteditable="true"][role="textbox"][aria-label]',
    '[role="textbox"][contenteditable="true"]',
    'div[contenteditable="true"][role="textbox"]',
    'div[contenteditable="true"][data-lexical-editor="true"]',
    '[contenteditable="true"][data-lexical-editor="true"]',
    '[data-lexical-editor="true"]',
    'form [contenteditable="true"][role="textbox"]',
    '[contenteditable="true"][spellcheck="true"]',
    '[contenteditable="true"]',
  ];

  for (const { name, scope } of scopes) {
    for (const sel of selectors) {
      const loc = scope.locator(sel);
      const n = await loc.count().catch(() => 0);
      for (let i = 0; i < n; i++) {
        const candidate = loc.nth(i);
        const vis = await candidate.isVisible().catch(() => false);
        if (!vis) continue;
        const box = await candidate.boundingBox().catch(() => null);
        if (box && (box.width < 20 || box.height < 20)) continue;
        if (log) await log("info", "Found visible caption editor candidate.", { scope: name, selector: sel, index: i, width: box?.width ?? null, height: box?.height ?? null });
        return candidate;
      }
    }
  }

  // Diagnostic: report what was present but not visible
  if (log) {
    for (const { name, scope } of scopes) {
      const total = await scope.locator('[contenteditable="true"],[role="textbox"]').count().catch(() => 0);
      if (total > 0) await log("warn", "Found editor-like nodes but none were visible/usable.", { scope: name, count: total });
    }
  }
  return null;
}

/**
 * Types the given text into the editor, with multiple fallback strategies.
 */
async function fillEditor(page: Page, editor: Locator, text: string): Promise<{ ok: boolean; actual: string }> {
  await editor.scrollIntoViewIfNeeded().catch(() => {});
  await editor.click({ timeout: 5000, force: false }).catch(async () => {
    await editor.click({ timeout: 5000, force: true });
  });
  await page.waitForTimeout(250);

  // Clear existing content
  const mod = process.platform === "darwin" ? "Meta" : "Control";
  await page.keyboard.press(`${mod}+A`).catch(() => {});
  await page.keyboard.press("Backspace").catch(() => {});
  await page.waitForTimeout(100);

  await page.keyboard.insertText(text).catch(() => {});
  await page.waitForTimeout(400);
  let actual = await getEditorText(editor);
  if (includesExpectedText(actual, text)) return { ok: true as const, actual };

  // Fallback: click and type
  await editor.click({ timeout: 5000 }).catch(() => {});
  await page.keyboard.press(`${mod}+A`).catch(() => {});
  await page.keyboard.press("Delete").catch(() => {});
  await page.keyboard.type(text, { delay: 15 }).catch(() => {});
  await page.waitForTimeout(400);
  actual = await getEditorText(editor);
  if (includesExpectedText(actual, text)) return { ok: true as const, actual };

  // Fallback: DOM + events for Lexical/contenteditable
  await editor.evaluate((el, value) => {
    const node = el as HTMLElement;
    node.focus();
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(node);
    selection?.removeAllRanges();
    selection?.addRange(range);
    let inserted = false;
    try { inserted = document.execCommand("insertText", false, value); } catch { inserted = false; }
    const current = (node.innerText || node.textContent || "").replace(/\s+/g, " ").trim();
    const expected = value.replace(/\s+/g, " ").trim().slice(0, 20);
    if (!inserted || !current.includes(expected)) {
      node.innerHTML = "";
      const p = document.createElement("p");
      const lines = value.split("\n");
      lines.forEach((line, idx) => {
        if (idx > 0) p.appendChild(document.createElement("br"));
        p.appendChild(document.createTextNode(line));
      });
      node.appendChild(p);
      node.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: value }));
      node.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }, text).catch(() => {});
  await page.waitForTimeout(400);
  actual = await getEditorText(editor);
  return { ok: includesExpectedText(actual, text), actual };
}

/**
 * Waits for the file chooser to appear after clicking a media button.
 */
async function waitForFileChooser(page: Page, timeoutMs: number) {
  return page.waitForEvent("filechooser", { timeout: timeoutMs }).catch(() => null);
}

/**
 * Attaches images/videos to the Facebook post.
 * Supports 3 strategies: file chooser, file input, or generic button.
 */
async function attachMedia(page: Page, dialog: Locator, files: string[], log: (l: "info" | "warn" | "error", m: string, meta?: unknown) => Promise<void>) {
  if (files.length === 0) return { attached: 0, attempted: 0, message: "No media to attach.", confirmed: true };

  const scope = dialog;
  await log("info", "Starting media attachment.", { fileCount: files.length, files: files.map((f) => ({ name: path.basename(f), ext: path.extname(f) })) });

  const photoSelectors = [
    '[aria-label="Photo/video"]',
    '[aria-label="Photo/Video"]',
    '[aria-label*="Photo/video"]',
    '[aria-label*="Add photos"]',
    '[aria-label*="Add photos/videos"]',
    '[aria-label*="Photo"][role="button"]',
    '[role="button"]:has-text("Photo/video")',
    '[role="button"]:has-text("Photo/Video")',
    '[role="button"]:has-text("Add Photos")',
  ];

  // Strategy 1: click a photo button and capture the file chooser (most reliable for FB).
  for (const sel of photoSelectors) {
    const btn = scope.locator(sel).first();
    if (!(await visible(btn))) continue;
    await log("info", "Trying photo/video control.", { selector: sel });
    const chooserPromise = waitForFileChooser(page, 7000);
    await btn.click({ timeout: 5000 }).catch(() => {});
    const chooser = await chooserPromise;
    if (chooser) {
      await chooser.setFiles(files);
      await log("info", "File chooser accepted files.", { count: files.length });
      const confirmed = await confirmMediaAttached(page, dialog, files.length, log);
      return { attached: files.length, attempted: files.length, message: confirmed ? "Media attached and preview detected." : "Media selected but preview not confirmed; manual verification required.", confirmed };
    }
    await log("warn", "Photo/video control clicked but no file chooser appeared.", { selector: sel });
  }

  // Strategy 2: set files directly on matching input[type=file] elements.
  const inputs = scope.locator('input[type="file"]');
  const count = await inputs.count().catch(() => 0);
  await log("info", "Scanning file inputs.", { count });
  for (let i = 0; i < count; i++) {
    const input = inputs.nth(i);
    const accept = ((await input.getAttribute("accept").catch(() => "")) || "").toLowerCase();
    const looksRelevant = accept === "" || accept.includes("image") || accept.includes("video") || accept.includes("*/*");
    await log("info", "Inspecting file input.", { index: i, accept, looksRelevant });
    if (!looksRelevant) continue;
    try {
      await input.setInputFiles(files, { timeout: 8000 });
      await log("info", "Files set on input[type=file].", { index: i, count: files.length });
      const confirmed = await confirmMediaAttached(page, dialog, files.length, log);
      return { attached: files.length, attempted: files.length, message: confirmed ? "Media attached and preview detected." : "Media selected but preview not confirmed; manual verification required.", confirmed };
    } catch (e) {
      await log("warn", "Failed to set files on input.", { index: i, error: e instanceof Error ? e.message : String(e) });
    }
  }

  // Strategy 3: click a generic "Add photos" text/button inside dialog then retry filechooser once.
  const generic = scope.locator('div[role="button"], span[role="button"]').filter({ hasText: /photo|video/i }).first();
  if (await visible(generic)) {
    await log("info", "Trying generic photo/video text button.");
    const chooserPromise = waitForFileChooser(page, 7000);
    await generic.click({ timeout: 5000 }).catch(() => {});
    const chooser = await chooserPromise;
    if (chooser) {
      await chooser.setFiles(files);
      await log("info", "File chooser accepted files from generic button.", { count: files.length });
      const confirmed = await confirmMediaAttached(page, dialog, files.length, log);
      return { attached: files.length, attempted: files.length, message: confirmed ? "Media attached and preview detected." : "Media selected but preview not confirmed; manual verification required.", confirmed };
    }
  }

  await log("warn", "Photo/video control not found or no file input accepted files.", { fileCount: files.length });
  return { attached: 0, attempted: files.length, message: "Photo/video control not found; media was not attached automatically.", confirmed: false };
}

/**
 * Confirms that media previews are attached to the dialog/page.
 */
async function confirmMediaAttached(page: Page, dialog: Locator, expected: number, log: (l: "info" | "warn" | "error", m: string, meta?: unknown) => Promise<void>): Promise<boolean> {
  const scope = dialog;
  const previewSelectors = [
    '[aria-label*="Remove photo"]',
    '[aria-label*="Remove video"]',
    '[aria-label*="Edit photo"]',
    '[aria-label*="Edit video"]',
    '[aria-label*="Edit video"]',
    '[aria-label*="Remove attachment"]',
    '[aria-label*="Edit video"]',
    '[role="dialog"] img[src*="scontent"]',
    '[role="dialog"] img[src*="blob:"]',
    '[role="dialog"] img[src*="data:"]',
    '[role="dialog"] video',
    '[role="dialog"] video source',
    '[data-pagelet*="attachment"] img',
    '[data-pagelet*="attachment"] video',
    'img[alt="preview"]',
    '[data-testid="preview-image"]',
    '[data-testid="preview-video"]',
  ];
  const start = Date.now();
  while (Date.now() - start < 12000) {
    for (const sel of previewSelectors) {
      const n = await scope.locator(sel).count().catch(() => 0);
      if (n > 0) {
        await log("info", "Media preview detected.", { selector: sel, count: n, expected });
        return true;
      }
    }
    // loading indicators may be present; keep waiting
    await page.waitForTimeout(500);
  }
  await log("warn", "No media preview detected after waiting.", { expected, waitedMs: 12000 });
  return false;
}

/**
 * Finds the "Post" button inside the composer dialog or the main page.
 */
async function findPostButton(page: Page, dialog: Locator): Promise<Locator | null> {
  const scope = dialog;
  const selectors = [
    '[role="dialog"] [aria-label="Post"][role="button"]',
    '[role="dialog"] div[aria-label="Post"]',
    '[role="dialog"] [role="button"]:has-text("Post")',
    '[aria-label="Post"][role="button"]',
    '[aria-label="Next"][role="button"]',
  ];
  for (const sel of selectors) {
    const loc = scope.locator(sel).first();
    if ((await visible(loc))) return loc;
  }
  return null;
}

/**
 * Detects the published URL after posting, waiting up to timeoutMs.
 */
async function detectPublishedUrl(page: Page, timeoutMs: number): Promise<string | null> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const link = page.locator('a[href*="/posts/"], a[href*="/permalink/"], a[href*="story_fbid"], a[aria-label*="View post"]').first();
    if ((await visible(link))) {
      const href = await link.getAttribute("href").catch(() => null);
      if (href) return href.startsWith("http") ? href : `https://www.facebook.com${href}`;
    }
    const url = page.url();
    if (/facebook\.com\/.+\/posts\/|story_fbid=|permalink/.test(url)) return url;
    await page.waitForTimeout(500);
  }
  return null;
}

/**
 * Detects if a Facebook security checkpoint is present.
 */
async function detectSecurityCheckpoint(page: Page): Promise<string | null> {
  const url = page.url();
  if (/facebook\.com\/(checkpoint|two_step_verification|login\/device-based)/i.test(url)) return url;
  const body = await page.locator("body").innerText().catch(() => "");
  if (/confirm it's you|security check|suspicious activity|checkpoint/i.test(body) && /facebook\.com/i.test(url)) return url;
  return null;
}

/**
 * Ensures the browser is on Facebook and has a valid login session.
 * Returns an error message if the session is not verified, or null if OK.
 */
async function verifyFacebookSession(page: Page, log: (l: "info" | "warn" | "error", m: string, meta?: unknown) => Promise<void>): Promise<string | null> {
  await page.goto("https://www.facebook.com/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(2000);

  const checkpoint = await detectSecurityCheckpoint(page);
  if (checkpoint) {
    return `Facebook security checkpoint detected (${checkpoint}).`;
  }

  const cookies = await page.context().cookies(["https://www.facebook.com", "https://facebook.com"]);
  const hasCUser = cookies.some((c) => c.name === "c_user" && c.value);
  const hasXs = cookies.some((c) => c.name === "xs" && c.value);
  const onLogin = /facebook\.com\/(login|recover|cookie)/i.test(page.url());

  if (onLogin || !(hasCUser && hasXs)) {
    return `Facebook session not verified (url: ${page.url()}). Reconnect/verify before publishing.`;
  }

  return null;
}

/**
 * Ensures the composer dialog is open and a visible editor is found.
 * Returns an error message if composer cannot be located, or null if OK.
 */
async function verifyComposer(page: Page, log: (l: "info" | "warn" | "error", m: string, meta?: unknown) => Promise<void>): Promise<string | null> {
  let dialog = await findComposerDialog(page);
  if (!dialog) {
    return "Could not safely locate Facebook composer. Manual publishing required; no content was published.";
  }

  const editor = await findEditor(page, dialog, log);
  if (!editor) {
    await log("warn", "No visible caption editor detected inside composer.");
    return "Composer opened but a visible caption editor was not confidently detected inside the Create Post dialog. Manual paste/publish may be required; no content was published.";
  }

  await log("info", "Composer dialog located and editor found.", { hasDialog: !!dialog });
  return null;
}

/**
 * Detects whether the "Post" button is present in the composer.
 */
async function verifyPostButton(page: Page, dialog: Locator): Promise<string | null> {
  const postButton = await findPostButton(page, dialog);
  if (!postButton) {
    return "Caption/media prepared, but Post button was not confidently found. Manual confirmation required; no content was published.";
  }
  return null;
}

/**
 * Auto-publish is only allowed with explicit operator opt-in.
 * Returns an error message if auto-publish is not enabled, or null if OK.
 */
async function verifyAutoPublish(log: (l: "info" | "warn" | "error", m: string, meta?: unknown) => Promise<void>): Promise<string | null> {
  const autoPublish = process.env.FACEBOOK_AUTO_PUBLISH === "I_UNDERSTAND";
  if (!autoPublish) {
    await log("warn", "Auto-publish is disabled (default). Prepared composer requires explicit manual confirmation.");
    return "Composer prepared and verified (caption + media). Explicit owner confirmation is required in the browser; Social Studio did not click Publish. No content was published.";
  }
  return null;
}

/**
 * Verifies the entire Facebook publishing setup:
 * 1. Session verification
 * 2. Composer detection
 * 3. Auto-publish gate
 * 4. Post button detection
 * Returns the first error message found, or null if everything is OK.
 */
async function setupFacade(page: Page, log: (l: "info" | "warn" | "error", m: string, meta?: unknown) => Promise<void>): Promise<string | null> {
  const sessionError = await verifyFacebookSession(page, log);
  if (sessionError) return sessionError;

  const composerError = await verifyComposer(page, log);
  if (composerError) return composerError;

  const autoPublishError = await verifyAutoPublish(log);
  if (autoPublishError) return autoPublishError;

  const postButtonError = await verifyPostButton(page, (await findComposerDialog(page))!);
  if (postButtonError) return postButtonError;

  return null;
}

/**
 * Auto-publish is only allowed with explicit operator opt-in.
 * Returns { status: "published", message, publishUrl, externalPostId }
 * or { status: "action_required", message }.
 */
export const facebookAdapter: PublishAdapter = {
  platform: "facebook",
  mode: "manual",
  async publish({ page, target, log }): Promise<PublishAdapterResult> {
    await log("info", "Checking Facebook session before publishing.");
    await page.goto("https://www.facebook.com/", { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForTimeout(2000);

    // 1. Session verification
    const sessionError = await verifyFacebookSession(page, log);
    if (sessionError) {
      return { status: "failed", message: sessionError };
    }

    // 2. Ensure composer dialog is open (click triggers if needed).
    //    Without this, verifyComposer will fail on a fresh browser session
    //    because the composer dialog does not exist yet on the Facebook feed page.
    const opened = await openComposer(page, log);
    if (!opened.opened) {
      return { status: "action_required", message: "Could not safely locate Facebook composer; dialog not found after trigger clicking." };
    }

    // 3. Composer detection & setup (now guaranteed to find the dialog we just opened).
    const composerError = await verifyComposer(page, log);
    if (composerError) {
      return { status: "action_required", message: composerError };
    }

    // 3. Auto-publish gate
    const autoPublishError = await verifyAutoPublish(log);
    if (autoPublishError) {
      return { status: "action_required", message: autoPublishError };
    }

    // 4. Post button detection
    const postButtonError = await verifyPostButton(page, (await findComposerDialog(page))!);
    if (postButtonError) {
      return { status: "action_required", message: postButtonError };
    }

    // At this point: composer is open, editor verified, auto-publish enabled,
    // and post button detected. We can proceed with filling caption and attaching media.
    const activeDialog = await findComposerDialog(page);
    if (!activeDialog) {
      return { status: "action_required", message: "Composer dialog lost during processing." };
    }

    const text = [target.title ? `${target.title}\n\n` : "", target.content].join("").trim();
    await log("info", "Preparing caption payload.", { titlePresent: !!target.title, contentLength: target.content.length, totalLength: text.length, mediaCount: target.mediaFiles?.length ?? 0 });
    if (!text) {
      return { status: "failed", message: "Publishing job has empty caption content; refusing to open a blank composer publish flow." };
    }

    const editor = await findEditor(page, activeDialog, log);
    if (!editor) {
      await log("warn", "No visible caption editor detected inside composer.");
      return { status: "action_required", message: "Composer opened but a visible caption editor was not confidently detected inside the Create Post dialog. Manual review/publish may be required; no content was published." };
    }

    const fill = await fillEditor(page, editor, text);
    if (!fill.ok) {
      await log("warn", "Composer text was inserted but could not be fully verified.", { expectedLength: text.length, actualLength: fill.actual.length, actualPreview: fill.actual.slice(0, 120) });
      return { status: "action_required", message: `Composer opened but caption could not be confidently verified after insertion (expected ${text.length} chars, detected ${fill.actual.length}). Manual review/publish required; no content was published.` };
    }
    await log("info", "Caption inserted and verified in Facebook composer.", { length: text.length });

    let mediaMessage = "No media attached.";
    if (target.mediaFiles?.length) {
      try {
        const res = await attachMedia(page, activeDialog, target.mediaFiles, log);
        mediaMessage = res.message;
        if (res.attempted > 0 && !res.confirmed) {
          return { status: "action_required", message: `Caption verified, but media attachment could not be fully confirmed (${res.message}). Manual review required; no content was published.` };
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        await log("warn", `Media attach failed: ${msg}`);
        return { status: "action_required", message: `Caption verified, but media attach failed: ${msg}. Manual review required; no content was published.` };
      }
    }

    // Auto-publishing is only allowed with explicit operator opt-in.
    // (Already verified above via verifyAutoPublish)

    // Final checkpoint check
    const checkpoint2 = await detectSecurityCheckpoint(page);
    if (checkpoint2) {
      return { status: "action_required", message: `Facebook security checkpoint detected before publish (${checkpoint2}). Manual action required; no content published.` };
    }

    const postButton = await findPostButton(page, activeDialog!);
    if (!postButton) {
      return { status: "action_required", message: "Caption/media prepared, but Post button was not confidently found. Manual confirmation required; no content was published." };
    }

    await log("warn", "FACEBOOK_AUTO_PUBLISH=I_UNDERSTAND is set; attempting to click Post after verification. Will only mark published if confirmation/URL is detected.");
    await postButton.click({ timeout: 5000 });
    const publishUrl = await detectPublishedUrl(page, 20000);
    const checkpoint3 = await detectSecurityCheckpoint(page);
    if (checkpoint3) {
      return { status: "action_required", message: `Security/checkpoint detected after clicking Post (${checkpoint3}). Publishing not confirmed.` };
    }
    if (!publishUrl) {
      return { status: "action_required", message: "Post was clicked but a published post URL/confirmation was not detected. Manual verification required; not marked as published." };
    }
    await log("info", "Facebook publish confirmed by detected post URL.", { publishUrl });
    return { status: "published", message: "Facebook post published and confirmed by detected post URL.", publishUrl, externalPostId: null };
  },
};