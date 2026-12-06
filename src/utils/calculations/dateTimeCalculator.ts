/**
 * Date & Time Calculator Core Engine
 * Strict local calendar arithmetic, leap year validation, clamped month math, and O(1) working days.
 */

import {
  addClampedMonthsToParts,
  addDaysToParts,
  countWeekdaysInRange,
  diffCalendarYMD,
  formatIsoDateParts,
  getDaysInMonth,
  getUtcDayOfWeek,
  getWeekdayName,
  isLeapYear,
  parseStrictIsoDateParts,
  partsToLocalNoonDate,
  toUtcEpochDays,
} from './dateCalendar.ts'

export { isLeapYear, getDaysInMonth }

export interface DateDifferenceResult {
  years: number
  months: number
  days: number
  totalDays: number
  totalWeeks: number
  remainingDaysAfterWeeks: number
  totalHours: number
  totalMinutes: number
  totalSeconds: number
  workingDays: number // Monday to Friday
  weekendDays: number // Saturday & Sunday
  isReversed: boolean
  formattedSummary: string
}

export interface AddSubtractResult {
  targetDate: string // YYYY-MM-DD
  formattedDate: string // e.g. Friday, 12 December 2026
  dayOfWeek: string
  isWeekend: boolean
  relativeDays: number
}

export interface CountdownResult {
  isPast: boolean
  days: number
  hours: number
  minutes: number
  seconds: number
  totalSeconds: number
  workingDaysLeft: number
  formattedTarget: string
}

const MAX_ADD_SUBTRACT_AMOUNT = 10_000

/**
 * Formats a Date object to YYYY-MM-DD
 */
export function formatLocalDateToISO(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Formats a date into a human readable string (e.g., "Monday, 15 August 2026")
 */
export function formatHumanDate(date: Date): string {
  return date.toLocaleDateString('en-IN', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

/**
 * Parses YYYY-MM-DD strictly at local noon (12:00:00) or returns null on malformed/impossible dates
 */
export function parseLocalDate(dateStr: string): Date | null {
  const parts = parseStrictIsoDateParts(dateStr)
  return parts ? partsToLocalNoonDate(parts) : null
}

/**
 * Calculates exact non-negative date difference with year/month/day breakdown and O(1) working days
 */
export function calculateDateDifference(
  startDateStr: string,
  endDateStr: string,
  includeEndDate = false
): DateDifferenceResult | null {
  const sParts = parseStrictIsoDateParts(startDateStr)
  const eParts = parseStrictIsoDateParts(endDateStr)
  if (!sParts || !eParts) return null

  const isReversed = toUtcEpochDays(sParts) > toUtcEpochDays(eParts)
  const start = isReversed ? eParts : sParts
  const rawEnd = isReversed ? sParts : eParts
  const end = includeEndDate ? addDaysToParts(rawEnd, 1) : rawEnd

  const { years, months, days, totalDays } = diffCalendarYMD(start, end)
  const { workingDays, weekendDays } = countWeekdaysInRange(start, end)

  const totalWeeks = Math.floor(totalDays / 7)
  const remainingDaysAfterWeeks = totalDays % 7
  const totalHours = totalDays * 24
  const totalMinutes = totalHours * 60
  const totalSeconds = totalMinutes * 60

  const summaryParts: string[] = []
  if (years > 0) summaryParts.push(`${years} ${years === 1 ? 'Year' : 'Years'}`)
  if (months > 0) summaryParts.push(`${months} ${months === 1 ? 'Month' : 'Months'}`)
  if (days > 0 || summaryParts.length === 0) summaryParts.push(`${days} ${days === 1 ? 'Day' : 'Days'}`)

  return {
    years,
    months,
    days,
    totalDays,
    totalWeeks,
    remainingDaysAfterWeeks,
    totalHours,
    totalMinutes,
    totalSeconds,
    workingDays,
    weekendDays,
    isReversed,
    formattedSummary: summaryParts.join(', '),
  }
}

/**
 * Adds or subtracts days, weeks, months, or years from a base date with month-end clamping and bounded weekday loops
 */
export function calculateAddSubtractDate(
  baseDateStr: string,
  amount: number,
  unit: 'days' | 'weeks' | 'months' | 'years',
  operation: 'add' | 'subtract',
  skipWeekends = false
): AddSubtractResult | null {
  const base = parseStrictIsoDateParts(baseDateStr)
  if (!base || !Number.isFinite(amount) || amount < 0 || amount > MAX_ADD_SUBTRACT_AMOUNT) {
    return null
  }

  const intAmount = Math.round(amount)
  const sign = operation === 'add' ? 1 : -1
  let target = base

  if (skipWeekends && unit === 'days') {
    // O(1) 5-day business week jump + bounded <= 6 step tail loop
    const fullWeeks = Math.floor(intAmount / 5)
    let rem = intAmount % 5
    if (fullWeeks > 0) {
      // Shift to nearest business weekday if starting on weekend and moving whole weeks
      let dow = getUtcDayOfWeek(target)
      if (dow === 6 || dow === 0) {
        let steps = 5
        while (steps > 0) {
          target = addDaysToParts(target, sign)
          dow = getUtcDayOfWeek(target)
          if (dow !== 0 && dow !== 6) steps--
        }
        target = addDaysToParts(target, sign * (fullWeeks - 1) * 7)
      } else {
        target = addDaysToParts(target, sign * fullWeeks * 7)
      }
    }
    while (rem > 0) {
      target = addDaysToParts(target, sign)
      const dow = getUtcDayOfWeek(target)
      if (dow !== 0 && dow !== 6) rem--
    }
  } else {
    switch (unit) {
      case 'days':
        target = addDaysToParts(base, sign * intAmount)
        break
      case 'weeks':
        target = addDaysToParts(base, sign * intAmount * 7)
        break
      case 'months':
        target = addClampedMonthsToParts(base, sign * intAmount)
        break
      case 'years':
        target = addClampedMonthsToParts(base, sign * intAmount * 12)
        break
    }
  }

  const dow = getUtcDayOfWeek(target)
  const isWeekend = dow === 0 || dow === 6
  const relativeDays = toUtcEpochDays(target) - toUtcEpochDays(base)

  return {
    targetDate: formatIsoDateParts(target),
    formattedDate: formatHumanDate(partsToLocalNoonDate(target)),
    dayOfWeek: getWeekdayName(target),
    isWeekend,
    relativeDays,
  }
}

/**
 * Computes live countdown from now until target date
 */
export function calculateLiveCountdown(targetDateStr: string): CountdownResult | null {
  const targetParts = parseStrictIsoDateParts(targetDateStr)
  if (!targetParts) return null

  const target = new Date(0)
  target.setFullYear(targetParts.year, targetParts.month - 1, targetParts.day)
  target.setHours(0, 0, 0, 0)
  const now = new Date()

  const diffMs = target.getTime() - now.getTime()
  const isPast = diffMs < 0
  const absSeconds = Math.floor(Math.abs(diffMs) / 1000)

  const days = Math.floor(absSeconds / 86400)
  const hours = Math.floor((absSeconds % 86400) / 3600)
  const minutes = Math.floor((absSeconds % 3600) / 60)
  const seconds = absSeconds % 60

  let workingDaysLeft = 0
  if (!isPast) {
    const todayParts = {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
    }
    workingDaysLeft = countWeekdaysInRange(todayParts, targetParts).workingDays
  }

  return {
    isPast,
    days,
    hours,
    minutes,
    seconds,
    totalSeconds: absSeconds,
    workingDaysLeft,
    formattedTarget: formatHumanDate(partsToLocalNoonDate(targetParts)),
  }
}
