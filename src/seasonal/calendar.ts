import type { RegionId } from "../region/region";

/** Anonymous Gregorian computus. Easter Sunday of `year`, local noon. */
export function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day, 12);
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  next.setDate(next.getDate() + days);
  return next;
}

export function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12).getTime();
}

export function inDays(date: Date, start: Date, end: Date): boolean {
  const time = startOfDay(date);
  return time >= startOfDay(start) && time <= startOfDay(end);
}

/** Carnival Friday through Ash Wednesday. Tuesday is Easter minus 47 days. */
export function carnivalWindow(year: number): { start: Date; end: Date; tuesday: Date } {
  const easter = easterSunday(year);
  return {
    start: addDays(easter, -51),
    tuesday: addDays(easter, -47),
    end: addDays(easter, -46),
  };
}

export function isNatal(date: Date): boolean {
  const month = date.getMonth();
  const day = date.getDate();
  if (month === 11 && day >= 1) return true;
  return month === 0 && day <= 6;
}

export function isHalloween(date: Date): boolean {
  return date.getMonth() === 9 && date.getDate() === 31;
}

export function isCarnaval(date: Date): boolean {
  const year = date.getFullYear();
  const current = carnivalWindow(year);
  if (inDays(date, current.start, current.end)) return true;
  // Early January is never carnival, but a date in late February belongs to that year's window.
  const next = carnivalWindow(year + 1);
  return inDays(date, next.start, next.end);
}

/** Brazil: 12 June. Portugal and everywhere else: 14 February. */
export function isNamorados(date: Date, region: RegionId): boolean {
  const month = date.getMonth();
  const day = date.getDate();
  if (region === "brasil") return month === 5 && day === 12;
  return month === 1 && day === 14;
}
