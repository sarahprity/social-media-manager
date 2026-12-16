import { chromium } from "playwright";
import path from "node:path";
import fs from "node:fs";
import { facebookAdapter } from "../scripts/publish-adapters/facebook.ts";

const html = fs.readFileSync(path.resolve(".tmp/fb-fixture/composer.html"), "utf8");
const missing = path.resolve(".tmp/fb-fixture/nope.png");
const log = async (level, message, meta) => { console.log(`[${level}] ${message}${meta ? " " + JSON.stringify(meta) : ""}`); };
const exe = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const browser = await chromium.launch({ headless: true, executablePath: exe });
const context = await browser.newContext();
await context.addCookies([{ name: "c_user", value: "123", domain: ".facebook.com", path: "/" }, { name: "xs", value: "abc", domain: ".facebook.com", path: "/" }]);
const page = await context.newPage();
await page.route("https://www.facebook.com/**", async (route) => { await route.fulfill({ status: 200, contentType: "text/html", body: html }); });
const result = await facebookAdapter.publish({ page, target: { platform: "facebook", jobId: "job1", postId: "post1", title: "Hello", content: "Caption body #test", mediaFiles: [missing] }, log }).catch(e=>({status:'threw', message: e.message}));
await browser.close();
console.log("RESULT:" + JSON.stringify(result));
