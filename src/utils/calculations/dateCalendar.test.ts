import { describe, it } from 'node:test'
import assert from 'node:assert'

import { calculateAge } from './age.ts'
import {
  addClampedMonthsToParts,
  countWeekdaysInRange,
  diffCalendarYMD,
  parseStrictIsoDateParts,
} from './dateCalendar.ts'
import {
  calculateAddSubtractDays,
  calculateDateDifference as calculateSimpleDateDifference,
} from './dateDifference.ts'
import {
  calculateAddSubtractDate,
  calculateDateDifference,
  parseLocalDate,
} from './dateTimeCalculator.ts'

describe('dateCalendar & Date/Age Engine Regression Tests', () => {
  it('parseStrictIsoDateParts & parseLocalDate reject impossible calendar dates without rolling over', () => {
    assert.strictEqual(parseStrictIsoDateParts('2023-02-30'), null)
    assert.strictEqual(parseStrictIsoDateParts('2023-02-29'), null)
    assert.strictEqual(parseStrictIsoDateParts('2023-13-01'), null)
    assert.strictEqual(parseStrictIsoDateParts('2023-00-10'), null)
    assert.strictEqual(parseStrictIsoDateParts('0000-01-01'), null)
    assert.strictEqual(parseStrictIsoDateParts('invalid-date'), null)
    assert.strictEqual(parseLocalDate('2023-02-30'), null)

    const validLeap = parseStrictIsoDateParts('2024-02-29')
    assert.deepStrictEqual(validLeap, { year: 2024, month: 2, day: 29 })
  })

  it('diffCalendarYMD produces non-negative days across Feb boundaries', () => {
    const start = parseStrictIsoDateParts('2023-01-31')!
    const end = parseStrictIsoDateParts('2023-03-01')!
    const diff = diffCalendarYMD(start, end)
    assert.ok(diff.days >= 0)
    assert.strictEqual(diff.years, 0)
    assert.strictEqual(diff.months, 1)
    assert.strictEqual(diff.days, 1)
    assert.strictEqual(diff.totalDays, 29)
  })

  it('calculateAge returns consistent non-negative days and Feb 29 anniversary on Feb 28 in non-leap years', () => {
    // End-of-month Jan 31 -> Mar 01 never produces negative days
    const nonNegative = calculateAge('2023-01-31', '2023-03-01')
    assert.strictEqual(nonNegative.success, true)
    assert.ok(nonNegative.data!.days >= 0)

    // Feb 29 birth date evaluated on non-leap Feb 28 celebrates today (daysUntil === 0)
    const leapOnFeb28 = calculateAge('2000-02-29', '2025-02-28')
    assert.strictEqual(leapOnFeb28.success, true)
    assert.strictEqual(leapOnFeb28.data!.years, 25)
    assert.strictEqual(leapOnFeb28.data!.months, 0)
    assert.strictEqual(leapOnFeb28.data!.days, 0)
    assert.strictEqual(leapOnFeb28.data!.nextBirthday.daysUntil, 0)

    // Future DOB and invalid target date are rejected
    assert.strictEqual(calculateAge('2030-01-01', '2025-01-01').success, false)
    assert.strictEqual(calculateAge('2000-01-01', '2025-02-30').success, false)
  })

  it('dateDifference rejects impossible dates and respects bounds', () => {
    assert.strictEqual(calculateSimpleDateDifference('2023-02-30', '2023-03-10').success, false)
    assert.strictEqual(calculateAddSubtractDays('2023-02-30', 5, 'add').success, false)
    assert.strictEqual(calculateAddSubtractDays('2023-01-01', 0, 'add').success, false)
    assert.strictEqual(calculateAddSubtractDays('2023-01-01', 4_000_000, 'add').success, false)

    const diff = calculateSimpleDateDifference('2023-01-31', '2023-03-01')
    assert.strictEqual(diff.success, true)
    assert.strictEqual(diff.data!.days, 1)
  })

  it('dateTimeCalculator includeEndDate advances calendar end date (+1 day -> exact 3 months for Q1)', () => {
    const q1 = calculateDateDifference('2026-01-01', '2026-03-31', true)
    assert.ok(q1 !== null)
    assert.strictEqual(q1.years, 0)
    assert.strictEqual(q1.months, 3)
    assert.strictEqual(q1.days, 0)
    assert.strictEqual(q1.totalDays, 90)

    // Invalid input returns null rather than silently substituting today
    assert.strictEqual(calculateDateDifference('2026-02-30', '2026-03-01', false), null)
  })

  it('addClampedMonthsToParts & calculateAddSubtractDate clamp month-end instead of overflowing', () => {
    assert.deepStrictEqual(addClampedMonthsToParts({ year: 2026, month: 1, day: 31 }, 1), {
      year: 2026,
      month: 2,
      day: 28,
    })

    const janPlus1 = calculateAddSubtractDate('2026-01-31', 1, 'months', 'add', false)
    assert.strictEqual(janPlus1?.targetDate, '2026-02-28')

    const leapPlus1Yr = calculateAddSubtractDate('2024-02-29', 1, 'years', 'add', false)
    assert.strictEqual(leapPlus1Yr?.targetDate, '2025-02-28')

    // Bounded skipWeekends from Saturday
    const skipSat = calculateAddSubtractDate('2026-01-03', 5, 'days', 'add', true)
    assert.strictEqual(skipSat?.targetDate, '2026-01-09')

    // Reject impossible baseDate or excessive amount
    assert.strictEqual(calculateAddSubtractDate('2026-02-30', 1, 'days', 'add'), null)
    assert.strictEqual(calculateAddSubtractDate('2026-01-01', 10001, 'days', 'add'), null)
  })

  it('countWeekdaysInRange computes 100-year span accurately in O(1)', () => {
    const start = parseStrictIsoDateParts('2020-01-01')!
    const end = parseStrictIsoDateParts('2120-01-01')!
    const res = countWeekdaysInRange(start, end)
    assert.strictEqual(res.workingDays + res.weekendDays, 36524) // 2100 is not a Gregorian leap year
    assert.ok(res.workingDays > 26000)
  })
})
