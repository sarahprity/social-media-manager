import assert from "node:assert/strict";
import { parseDateTimeLocalAsTimeZone, formatDateTimeLocalInTimeZone, formatInTimeZone, APP_TIME_ZONE } from "../src/shared/lib/timezone";

// 2026-05-20 09:30 in Asia/Dhaka (+06:00) => 03:30:00Z
const d = parseDateTimeLocalAsTimeZone("2026-05-20T09:30", APP_TIME_ZONE);
assert(d);
assert.equal(d.toISOString(), "2026-05-20T03:30:00.000Z");
assert.equal(formatDateTimeLocalInTimeZone(d, APP_TIME_ZONE), "2026-05-20T09:30");
assert.equal(formatInTimeZone(d, APP_TIME_ZONE).includes("2026"), true);

// invalid
assert.equal(parseDateTimeLocalAsTimeZone("nope", APP_TIME_ZONE), null);

console.log("timezone tests passed");
