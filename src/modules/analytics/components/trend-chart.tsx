import type { AnalyticsTrendPoint } from "../types";

function toPoints(values: Array<number | null>, width: number, height: number, max: number) {
  if (values.length === 0) return "";
  return values.map((v, i) => {
    const x = values.length === 1 ? width / 2 : (i / (values.length - 1)) * width;
    const y = v == null || max <= 0 ? height : height - (v / max) * height;
    return `${x},${y}`;
  }).join(" ");
}

export function TrendChart({ data }: { data: AnalyticsTrendPoint[] }) {
  const width = 720;
  const height = 220;
  const pad = 16;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const series = [
    { key: "views", color: "#4f46e5", label: "Views" },
    { key: "likes", color: "#059669", label: "Likes" },
    { key: "comments", color: "#d97706", label: "Comments" },
    { key: "shares", color: "#dc2626", label: "Shares" },
  ] as const;
  const max = Math.max(1, ...data.flatMap((d) => [d.views ?? 0, d.likes ?? 0, d.comments ?? 0, d.shares ?? 0]));

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-3 text-xs text-slate-500">
        {series.map((s) => <span key={s.key} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />{s.label}</span>)}
      </div>
      {data.length === 0 ? <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">No collected trend data yet.</div> : (
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full rounded-xl border border-slate-200 bg-white">
          <line x1={pad} y1={height-pad} x2={width-pad} y2={height-pad} stroke="#e2e8f0" />
          <line x1={pad} y1={pad} x2={pad} y2={height-pad} stroke="#e2e8f0" />
          {series.map((s) => {
            const values = data.map((d) => d[s.key] as number | null);
            const points = toPoints(values, innerW, innerH, max);
            return <g key={s.key} transform={`translate(${pad},${pad})`}><polyline fill="none" stroke={s.color} strokeWidth="2.5" points={points} strokeLinejoin="round" strokeLinecap="round" /></g>;
          })}
        </svg>
      )}
      {data.length > 0 ? <div className="mt-2 flex justify-between text-[11px] text-slate-400"><span>{data[0].date}</span><span>{data[data.length-1].date}</span></div> : null}
    </div>
  );
}
