import assert from "node:assert/strict";
import { parseMetricsFromText, computeEngagementRate, hasAnyMetric } from "../src/modules/analytics/lib/parse";

const sample = `Post insights\n1.2K likes  345 comments  67 shares  89K views`;
const m = parseMetricsFromText(sample);
assert.deepEqual(m, { likes: 1200, comments: 345, shares: 67, views: 89000 });
assert.equal(hasAnyMetric(m), true);
assert.equal(computeEngagementRate(m), 1.81);

const partial = "12 comments only";
const p = parseMetricsFromText(partial);
assert.deepEqual(p, { likes: null, comments: 12, shares: null, views: null });
assert.equal(computeEngagementRate(p), null); // no views => N/A

const none = "This page has no visible metrics";
const n = parseMetricsFromText(none);
assert.equal(hasAnyMetric(n), false);

console.log("analytics parse tests passed");
