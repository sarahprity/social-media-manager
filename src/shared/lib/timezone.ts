export const APP_TIME_ZONE = "Asia/Dhaka";

export function formatInTimeZone(date: Date, timeZone = APP_TIME_ZONE): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function partsInTimeZone(date: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? "0");
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute"), second: get("second") };
}

// Convert a wall-clock time in `timeZone` to a UTC Date.
export function zonedWallTimeToUtc(input: { year: number; month: number; day: number; hour: number; minute: number; second?: number }, timeZone = APP_TIME_ZONE): Date {
  const desired = Date.UTC(input.year, input.month - 1, input.day, input.hour, input.minute, input.second ?? 0);
  let utc = desired;
  for (let i = 0; i < 3; i++) {
    const actual = partsInTimeZone(new Date(utc), timeZone);
    const actualAsUtc = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute, actual.second);
    const diff = desired - actualAsUtc;
    if (diff === 0) break;
    utc += diff;
  }
  return new Date(utc);
}

export function parseDateTimeLocalAsTimeZone(value: string, timeZone = APP_TIME_ZONE): Date | null {
  // expects "YYYY-MM-DDTHH:mm"
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m;
  const date = zonedWallTimeToUtc({ year: Number(y), month: Number(mo), day: Number(d), hour: Number(h), minute: Number(mi) }, timeZone);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateTimeLocalInTimeZone(date: Date, timeZone = APP_TIME_ZONE): string {
  const p = partsInTimeZone(date, timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}
