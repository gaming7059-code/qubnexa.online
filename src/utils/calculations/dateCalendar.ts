/**
 * Shared strict Gregorian calendar arithmetic utilities (UTC day-count safe, zero DST drift, no negative days).
 */

export interface DateParts {
  year: number
  month: number // 1-12
  day: number // 1-31
}

export interface CalendarDiff {
  years: number
  months: number
  days: number
  totalDays: number
}

const MS_PER_DAY = 86_400_000
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export function getDaysInMonth(year: number, monthIndex0: number): number {
  const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return days[monthIndex0] ?? 30
}

/**
 * Strictly parses a YYYY-MM-DD calendar date without silent JS Date rollover or 2-digit year 1900 coercion.
 */
export function parseStrictIsoDateParts(dateStr: string): DateParts | null {
  if (typeof dateStr !== 'string') return null
  const match = ISO_DATE_RE.exec(dateStr.trim())
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])

  if (year < 1 || month < 1 || month > 12) return null
  const maxDay = getDaysInMonth(year, month - 1)
  if (day < 1 || day > maxDay) return null

  return { year, month, day }
}

/**
 * Builds a Date anchored at local noon (12:00:00) using setFullYear so years < 100 stay literal.
 */
export function partsToLocalNoonDate(parts: DateParts): Date {
  const d = new Date(0)
  d.setFullYear(parts.year, parts.month - 1, parts.day)
  d.setHours(12, 0, 0, 0)
  return d
}

export function formatIsoDateParts(parts: DateParts): string {
  const y = String(parts.year).padStart(4, '0')
  const m = String(parts.month).padStart(2, '0')
  const d = String(parts.day).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function toUtcEpochDays(parts: DateParts): number {
  const utc = Date.UTC(parts.year, parts.month - 1, parts.day)
  // Set UTC full year cleanly for years 0..99 as well
  const dt = new Date(utc)
  dt.setUTCFullYear(parts.year, parts.month - 1, parts.day)
  return Math.round(dt.getTime() / MS_PER_DAY)
}

export function utcEpochDaysToParts(epochDays: number): DateParts {
  const dt = new Date(epochDays * MS_PER_DAY)
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  }
}

export function addDaysToParts(parts: DateParts, offsetDays: number): DateParts {
  return utcEpochDaysToParts(toUtcEpochDays(parts) + offsetDays)
}

/**
 * Adds or subtracts whole calendar months, clamping day to the target month's last valid day.
 */
export function addClampedMonthsToParts(parts: DateParts, deltaMonths: number): DateParts {
  const zeroBasedMonth = parts.month - 1 + deltaMonths
  const targetYear = parts.year + Math.floor(zeroBasedMonth / 12)
  const targetMonth0 = ((zeroBasedMonth % 12) + 12) % 12
  const clampedDay = Math.min(parts.day, getDaysInMonth(targetYear, targetMonth0))
  return {
    year: targetYear,
    month: targetMonth0 + 1,
    day: clampedDay,
  }
}

export function getWeekdayName(parts: DateParts): string {
  const dt = new Date(0)
  dt.setUTCFullYear(parts.year, parts.month - 1, parts.day)
  return WEEKDAYS[dt.getUTCDay()]
}

export function getUtcDayOfWeek(parts: DateParts): number {
  const dt = new Date(0)
  dt.setUTCFullYear(parts.year, parts.month - 1, parts.day)
  return dt.getUTCDay()
}

/**
 * Computes exact non-negative calendar years/months/days and total UTC days between start and end (start <= end).
 * Anchors elapsed months via addClampedMonthsToParts so month-end and Feb 29 non-leap anniversaries (Feb 28) stay consistent.
 */
export function diffCalendarYMD(start: DateParts, end: DateParts): CalendarDiff {
  const totalDays = toUtcEpochDays(end) - toUtcEpochDays(start)
  if (totalDays <= 0) {
    return { years: 0, months: 0, days: 0, totalDays }
  }

  let totalMonths = (end.year - start.year) * 12 + (end.month - start.month)
  const anchorInEndMonthDay = Math.min(start.day, getDaysInMonth(end.year, end.month - 1))
  if (end.day < anchorInEndMonthDay) {
    totalMonths -= 1
  }

  const anchorDate = addClampedMonthsToParts(start, totalMonths)
  const days = Math.max(0, toUtcEpochDays(end) - toUtcEpochDays(anchorDate))
  const years = Math.floor(totalMonths / 12)
  const months = totalMonths % 12

  return { years, months, days, totalDays }
}

/**
 * O(1) calculation of Mon-Fri working days and Sat-Sun weekend days in [start, endExclusive).
 */
export function countWeekdaysInRange(
  start: DateParts,
  endExclusive: DateParts
): { workingDays: number; weekendDays: number } {
  const totalDays = toUtcEpochDays(endExclusive) - toUtcEpochDays(start)
  if (totalDays <= 0) {
    return { workingDays: 0, weekendDays: 0 }
  }

  const fullWeeks = Math.floor(totalDays / 7)
  const remainder = totalDays % 7
  const startDow = getUtcDayOfWeek(start)

  let remWeekdays = 0
  for (let i = 0; i < remainder; i++) {
    const dow = (startDow + i) % 7
    if (dow !== 0 && dow !== 6) {
      remWeekdays++
    }
  }

  const workingDays = fullWeeks * 5 + remWeekdays
  return {
    workingDays,
    weekendDays: totalDays - workingDays,
  }
}
