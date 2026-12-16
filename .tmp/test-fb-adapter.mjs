import { chromium } from "playwright";
import path from "node:path";
import fs from "node:fs";
import { facebookAdapter } from "../scripts/publish-adapters/facebook.ts";

const fixturePath = path.resolve(".tmp/fb-fixture/composer.html");
const html = fs.readFileSync(fixturePath, "utf8");
const imagePath = path.resolve(".tmp/fb-fixture/test-image.png");
const videoPath = path.resolve(".tmp/fb-fixture/test-video.mp4");
fs.writeFileSync(imagePath, Buffer.from([137,80,78,71,13,10,26,10]));
fs.writeFileSync(videoPath, Buffer.from("fake mp4 content"));

const log = async (level, message) => { console.log(`[${level}] ${message}`); };

async function runCase(name, { files = [], auto = false }) {
  const exeCandidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  const executablePath = exeCandidates.find((p) => fs.existsSync(p));
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  const context = await browser.newContext();
  await context.addCookies([
    { name: "c_user", value: "123", domain: ".facebook.com", path: "/" },
    { name: "xs", value: "abc", domain: ".facebook.com", path: "/" },
  ]);
  const page = await context.newPage();
  await page.route("https://www.facebook.com/**", async (route) => {
    await route.fulfill({ status: 200, contentType: "text/html", body: html });
  });
  if (auto) process.env.FACEBOOK_AUTO_PUBLISH = "I_UNDERSTAND"; else delete process.env.FACEBOOK_AUTO_PUBLISH;
  const result = await Promise.race([
    facebookAdapter.publish({
      page,
      target: { platform: "facebook", jobId: "job1", postId: "post1", title: "Hello", content: "Caption body #test", mediaFiles: files },
      log,
    }),
    new Promise((_, reject) => setTimeout(() => reject(new Error("TIMEOUT")), 30000)),
  ]);
  const fixtureState = await page.evaluate(() => window.__fixture).catch(() => null);
  const url = page.url();
  await browser.close();
  console.log(`CASE:${name}:RESULT:${JSON.stringify(result)}`);
  console.log(`CASE:${name}:STATE:${JSON.stringify(fixtureState)}`);
  console.log(`CASE:${name}:URL:${url}`);
}

await runCase("manual-text-only", { files: [], auto: false });
await runCase("manual-with-media", { files: [imagePath, videoPath], auto: false });
await runCase("auto-publish-confirmed", { files: [imagePath], auto: true });
