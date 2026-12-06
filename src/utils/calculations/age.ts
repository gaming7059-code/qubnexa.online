/**
 * Pure Calculation Functions for Age Calculator
 * Accurate Gregorian calendar math accounting for leap years and variable month lengths.
 */

import {
  diffCalendarYMD,
  getWeekdayName,
  isLeapYear,
  parseStrictIsoDateParts,
  partsToLocalNoonDate,
  toUtcEpochDays,
  type DateParts,
} from './dateCalendar.ts'

export interface AgeCalculationResult {
  years: number
  months: number
  days: number
  totalMonths: number
  totalWeeks: number
  remainingDaysInWeek: number
  totalDays: number
  totalHours: number
  nextBirthday: {
    daysUntil: number
    weekday: string
    dateString: string
  }
}

export interface AgeResult {
  success: boolean
  data?: AgeCalculationResult
  error?: string
}

function getBirthdayInYear(birth: DateParts, year: number): DateParts {
  // For February 29 birthdays in non-leap years, celebrate on February 28
  if (birth.month === 2 && birth.day === 29 && !isLeapYear(year)) {
    return { year, month: 2, day: 28 }
  }
  return { year, month: birth.month, day: birth.day }
}

/**
 * Validates and calculates precise calendar age
 * @param birthDateStr Date string in 'YYYY-MM-DD' format
 * @param targetDateStr Optional target date in 'YYYY-MM-DD' format (defaults to current date)
 */
export function calculateAge(birthDateStr: string, targetDateStr?: string): AgeResult {
  if (!birthDateStr) {
    return { success: false, error: 'Please enter your date of birth.' }
  }

  const birth = parseStrictIsoDateParts(birthDateStr)
  if (!birth) {
    return { success: false, error: 'Please enter a valid date of birth.' }
  }

  let target: DateParts
  if (targetDateStr !== undefined && targetDateStr !== '') {
    const parsedTarget = parseStrictIsoDateParts(targetDateStr)
    if (!parsedTarget) {
      return { success: false, error: 'Please enter a valid target date.' }
    }
    target = parsedTarget
  } else {
    const now = new Date()
    target = {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
    }
  }

  const birthEpoch = toUtcEpochDays(birth)
  const targetEpoch = toUtcEpochDays(target)

  if (birthEpoch > targetEpoch) {
    return { success: false, error: 'Date of birth cannot be in the future relative to the target date.' }
  }

  const { years, months, days, totalDays } = diffCalendarYMD(birth, target)
  const totalWeeks = Math.floor(totalDays / 7)
  const remainingDaysInWeek = totalDays % 7
  const totalMonths = years * 12 + months
  const totalHours = totalDays * 24

  let nextBdayYear = target.year
  let nextBday = getBirthdayInYear(birth, nextBdayYear)
  if (toUtcEpochDays(nextBday) < targetEpoch) {
    nextBdayYear += 1
    nextBday = getBirthdayInYear(birth, nextBdayYear)
  }

  const daysUntilNext = toUtcEpochDays(nextBday) - targetEpoch
  const weekday = getWeekdayName(nextBday)
  const dateString = partsToLocalNoonDate(nextBday).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

  return {
    success: true,
    data: {
      years,
      months,
      days,
      totalMonths,
      totalWeeks,
      remainingDaysInWeek,
      totalDays,
      totalHours,
      nextBirthday: {
        daysUntil: daysUntilNext,
        weekday,
        dateString,
      },
    },
  }
}
