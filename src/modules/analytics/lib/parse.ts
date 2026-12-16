export type CollectedMetrics = {
  likes: number | null;
  comments: number | null;
  shares: number | null;
  views: number | null;
};

function toInt(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  const cleaned = raw.replace(/[\s,\u00A0]/g, "").trim().toLowerCase();
  if (!cleaned) return null;
  const m = cleaned.match(/^([0-9]*\.?[0-9]+)([kmb])?$/i);
  if (!m) {
    const digits = cleaned.replace(/[^0-9]/g, "");
    if (!digits) return null;
    const n = Number(digits);
    return Number.isFinite(n) ? n : null;
  }
  const n = Number(m[1]);
  if (!Number.isFinite(n)) return null;
  const mult = m[2]?.toLowerCase();
  const factor = mult === "b" ? 1_000_000_000 : mult === "m" ? 1_000_000 : mult === "k" ? 1_000 : 1;
  return Math.round(n * factor);
}

function pickMetric(text: string, patterns: RegExp[]): number | null {
  for (const p of patterns) {
    const m = text.match(p);
    if (m) {
      const val = toInt(m[1] ?? m[2] ?? null);
      if (val !== null) return val;
    }
  }
  return null;
}

export function parseMetricsFromText(text: string): CollectedMetrics {
  const t = ` ${text.replace(/\s+/g, " ")} `;
  const likes = pickMetric(t, [
    /([0-9][0-9.,\s]*[KMBkmb]?)\s*(?:likes?|reactions?|people reacted|others?)/i,
    /(?:likes?|reactions?)\s*[:\-]?\s*([0-9][0-9.,\s]*[KMBkmb]?)/i,
  ]);
  const comments = pickMetric(t, [
    /([0-9][0-9.,\s]*[KMBkmb]?)\s*comments?/i,
    /(?:comments?)\s*[:\-]?\s*([0-9][0-9.,\s]*[KMBkmb]?)/i,
  ]);
  const shares = pickMetric(t, [
    /([0-9][0-9.,\s]*[KMBkmb]?)\s*(?:shares?|reposts?|retweets?)/i,
    /(?:shares?|reposts?|retweets?)\s*[:\-]?\s*([0-9][0-9.,\s]*[KMBkmb]?)/i,
  ]);
  const views = pickMetric(t, [
    /([0-9][0-9.,\s]*[KMBkmb]?)\s*(?:views?|plays?|impressions?)/i,
    /(?:views?|plays?|impressions?)\s*[:\-]?\s*([0-9][0-9.,\s]*[KMBkmb]?)/i,
  ]);
  return { likes, comments, shares, views };
}

export function hasAnyMetric(m: CollectedMetrics): boolean {
  return m.likes !== null || m.comments !== null || m.shares !== null || m.views !== null;
}

export function computeEngagementRate(metrics: CollectedMetrics): number | null {
  const interactions = (metrics.likes ?? 0) + (metrics.comments ?? 0) + (metrics.shares ?? 0);
  const views = metrics.views;
  if (views == null || views <= 0) return null;
  if (metrics.likes == null && metrics.comments == null && metrics.shares == null) return null;
  return Number(((interactions / views) * 100).toFixed(2));
}
