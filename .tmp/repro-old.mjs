import { chromium } from "playwright";
import path from "node:path";
import fs from "node:fs";
const html = fs.readFileSync(path.resolve(".tmp/fb-fixture/composer.html"), "utf8");
const exe = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const browser = await chromium.launch({ headless: true, executablePath: exe });
const context = await browser.newContext();
await context.addCookies([{ name: "c_user", value: "123", domain: ".facebook.com", path: "/" }, { name: "xs", value: "abc", domain: ".facebook.com", path: "/" }]);
const page = await context.newPage();
await page.route("https://www.facebook.com/**", async (route) => { await route.fulfill({ status: 200, contentType: "text/html", body: html }); });
await page.goto("https://www.facebook.com/", { waitUntil: "domcontentloaded" });
// old agent behavior
const composerSelectors = [
  '[role="button"][aria-label*="What\'s on your mind" i]',
  '[role="button"][aria-label*="Create a post" i]',
  '[aria-label="Create a post"]',
  'div[role="button"] span:has-text("What\'s on your mind")',
];
let opened = false;
for (const sel of composerSelectors) {
  const loc = page.locator(sel).first();
  if (await loc.count().catch(() => 0)) { await loc.click({ timeout: 5000 }).catch(() => {}); opened = true; break; }
}
await page.waitForTimeout(1500);
const editor = page.locator('[role="textbox"][contenteditable="true"], div[contenteditable="true"][role="textbox"]').first();
const found = await editor.count().catch(() => 0);
const vis = found ? await editor.isVisible().catch(() => false) : false;
console.log(JSON.stringify({ opened, foundCount: found, visible: vis }));
// what the old code would do
if (found) { await editor.click({timeout:5000}).catch(()=>{}); await page.keyboard.insertText("hello"); }
const text = await page.evaluate(()=> (document.getElementById('editor')?.innerText||'').trim());
console.log(JSON.stringify({ textAfterOldBehavior: text }));
await browser.close();
