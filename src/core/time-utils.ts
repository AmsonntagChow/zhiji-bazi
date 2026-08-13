/**
 * Timezone-aware date helpers, pure stdlib (Intl.DateTimeFormat only).
 *
 * Why not Luxon: Bun runs Intl natively; we need only basic operations
 * (extract local components, build Date from local components, add days).
 * Luxon is ~70KB and overkill.
 *
 * DST edge: assumes inputs are not on the DST spring-forward gap.
 * BaZi fixtures avoid these (no fixture is at 2024-03-10T02:30 America/New_York type).
 */

export interface LocalComponents {
  year: number;
  month: number;   // 1-12
  day: number;     // 1-31
  hour: number;    // 0-23
  minute: number;  // 0-59
  second: number;  // 0-59
}

/** Extract local clock components in IANA timezone. */
export function localComponents(date: Date, tz: string): LocalComponents {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric", month: "numeric", day: "numeric",
    hour: "numeric", minute: "numeric", second: "numeric",
    hour12: false,
  });
  const out: Partial<LocalComponents> = {};
  for (const part of fmt.formatToParts(date)) {
    if (part.type === "literal") continue;
    const n = parseInt(part.value, 10);
    if (part.type === "year")   out.year = n;
    if (part.type === "month")  out.month = n;
    if (part.type === "day")    out.day = n;
    if (part.type === "hour")   out.hour = n === 24 ? 0 : n;  // some locales emit 24
    if (part.type === "minute") out.minute = n;
    if (part.type === "second") out.second = n;
  }
  return {
    year:   out.year   ?? 0,
    month:  out.month  ?? 1,
    day:    out.day    ?? 1,
    hour:   out.hour   ?? 0,
    minute: out.minute ?? 0,
    second: out.second ?? 0,
  };
}

/** Construct a Date at the given local clock time in the given IANA timezone. */
export function dateFromLocalTZ(
  c: { year: number; month: number; day: number; hour?: number; minute?: number; second?: number },
  tz: string,
): Date {
  const hour = c.hour ?? 0;
  const minute = c.minute ?? 0;
  const second = c.second ?? 0;

  // Goal: find Date `d` such that localComponents(d, tz) == requested wall clock.
  // Iterate fixed-point: guess + (requestedUTC - localAsUTC) → converges in ≤2 iterations.
  // 3rd iteration only triggers on DST spring-forward gap (skip nonexistent times).
  const requestedAsUTC = Date.UTC(c.year, c.month - 1, c.day, hour, minute, second);
  let guess = new Date(requestedAsUTC);
  for (let iter = 0; iter < 3; iter++) {
    const local = localComponents(guess, tz);
    const localAsUTC = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second);
    const diffMs = requestedAsUTC - localAsUTC;
    if (diffMs === 0) return guess;
    guess = new Date(guess.getTime() + diffMs);
  }
  return guess;
}

/** Day-of-year start (00:00:00) in the given timezone. */
export function startOfDayInTZ(date: Date, tz: string): Date {
  const c = localComponents(date, tz);
  return dateFromLocalTZ({ year: c.year, month: c.month, day: c.day, hour: 0, minute: 0, second: 0 }, tz);
}

/** Add `days` calendar days to a Date relative to TZ wall clock. */
export function addDaysInTZ(date: Date, days: number, tz: string): Date {
  const c = localComponents(date, tz);
  return dateFromLocalTZ({
    year: c.year, month: c.month, day: c.day + days,
    hour: c.hour, minute: c.minute, second: c.second,
  }, tz);
}

/** Whole-day diff from `from` to `to` in TZ wall clock, integer (truncates time-of-day). */
export function dayDiffInTZ(from: Date, to: Date, tz: string): number {
  const fStart = startOfDayInTZ(from, tz);
  const tStart = startOfDayInTZ(to, tz);
  return Math.round((tStart.getTime() - fStart.getTime()) / (24 * 60 * 60 * 1000));
}

/** Format date as "YYYY-MM-DDTHH:mm:ss" in given TZ. */
export function formatLocalISO(date: Date, tz: string): string {
  const c = localComponents(date, tz);
  return (
    `${c.year.toString().padStart(4, "0")}-` +
    `${c.month.toString().padStart(2, "0")}-` +
    `${c.day.toString().padStart(2, "0")}T` +
    `${c.hour.toString().padStart(2, "0")}:` +
    `${c.minute.toString().padStart(2, "0")}:` +
    `${c.second.toString().padStart(2, "0")}`
  );
}

/** Format date as ISO8601 UTC ("YYYY-MM-DDTHH:mm:ssZ"). */
export function formatUTCISO(date: Date): string {
  return date.toISOString().replace(/\.\d+Z$/, "Z");
}
