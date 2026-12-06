/**
 * Pure Calculation Functions for Date Difference Calculator
 * Computes calendar differences, total units, and date addition/subtraction.
 */

import {
  addDaysToParts,
  diffCalendarYMD,
  formatIsoDateParts,
  getWeekdayName,
  parseStrictIsoDateParts,
  partsToLocalNoonDate,
  toUtcEpochDays,
} from './dateCalendar.ts'

export interface DateDifferenceResultData {
  years: number
  months: number
  days: number
  totalDays: number
  totalWeeks: number
  remainingDays: number
  totalMonths: number
  isReversed: boolean
  formattedDifference: string
  formattedTotalDays: string
}

export interface AddSubtractDaysResultData {
  startDate: string
  days: number
  operation: 'add' | 'subtract'
  resultDateISO: string
  formattedDate: string
  weekday: string
}

export interface DateCalcResult<T> {
  success: boolean
  data?: T
  error?: string
}

const MAX_DAY_OFFSET = 3_650_000

/**
 * Mode 1: Calculate difference between two dates
 */
export function calculateDateDifference(
  startDateStr: string,
  endDateStr: string
): DateCalcResult<DateDifferenceResultData> {
  if (!startDateStr || !endDateStr) {
    return { success: false, error: 'Please enter both start and end dates.' }
  }

  const sParts = parseStrictIsoDateParts(startDateStr)
  const eParts = parseStrictIsoDateParts(endDateStr)

  if (!sParts || !eParts) {
    return { success: false, error: 'Please enter valid calendar dates.' }
  }

  const isReversed = toUtcEpochDays(sParts) > toUtcEpochDays(eParts)
  const [dStart, dEnd] = isReversed ? [eParts, sParts] : [sParts, eParts]

  const { years, months, days, totalDays } = diffCalendarYMD(dStart, dEnd)
  const totalWeeks = Math.floor(totalDays / 7)
  const remainingDays = totalDays % 7
  const totalMonths = years * 12 + months

  const parts: string[] = []
  if (years > 0) parts.push(`${years} ${years === 1 ? 'Year' : 'Years'}`)
  if (months > 0) parts.push(`${months} ${months === 1 ? 'Month' : 'Months'}`)
  if (days > 0 || parts.length === 0) parts.push(`${days} ${days === 1 ? 'Day' : 'Days'}`)

  const formattedDifference = parts.join(', ')
  const formattedTotalDays = `Total: ${totalDays.toLocaleString('en-IN')} ${totalDays === 1 ? 'Day' : 'Days'}`

  return {
    success: true,
    data: {
      years,
      months,
      days,
      totalDays,
      totalWeeks,
      remainingDays,
      totalMonths,
      isReversed,
      formattedDifference,
      formattedTotalDays,
    },
  }
}

/**
 * Mode 2: Add or Subtract days from a starting date
 */
export function calculateAddSubtractDays(
  startDateStr: string,
  days: number,
  operation: 'add' | 'subtract'
): DateCalcResult<AddSubtractDaysResultData> {
  if (!startDateStr) {
    return { success: false, error: 'Please select a starting date.' }
  }

  if (!Number.isFinite(days) || days <= 0 || days > MAX_DAY_OFFSET) {
    return { success: false, error: 'Please enter a valid positive number of days.' }
  }

  const startParts = parseStrictIsoDateParts(startDateStr)
  if (!startParts) {
    return { success: false, error: 'Invalid starting date.' }
  }

  const roundedDays = Math.round(days)
  const dayOffset = operation === 'add' ? roundedDays : -roundedDays
  const resultParts = addDaysToParts(startParts, dayOffset)
  if (resultParts.year < 1 || resultParts.year > 9999) {
    return { success: false, error: 'Resulting date is outside supported calendar range.' }
  }

  const resultDateISO = formatIsoDateParts(resultParts)
  const formattedDate = partsToLocalNoonDate(resultParts).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  const weekday = getWeekdayName(resultParts)

  return {
    success: true,
    data: {
      startDate: startDateStr,
      days: roundedDays,
      operation,
      resultDateISO,
      formattedDate,
      weekday,
    },
  }
}
