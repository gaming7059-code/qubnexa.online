import { describe, it } from 'node:test'
import assert from 'node:assert'

import {
  analyzeCompetitorMarket,
  calculatePriceChange,
  computeCompetitorBenchmark,
  filterAndSortPriceEntries,
  formatChangePercentLabel,
  parseStoredPricingEntries,
  validateNewPriceEntry,
  type PriceEntry,
} from './competitorPricing.ts'
import { calculateSalaryBreakdown } from './salary.ts'
import { calculateVatImport } from './vatImport.ts'

describe('Competitor Pricing Tracker Regression Tests', () => {
  const sampleMixed: PriceEntry[] = [
    {
      id: '1',
      competitor: 'Alpha',
      product: 'Plan A',
      currentPrice: 40,
      previousPrice: 50,
      currency: 'USD',
      notes: '',
      lastChecked: '2026-01-01',
    },
    {
      id: '2',
      competitor: 'Beta',
      product: 'Plan B',
      currentPrice: 3500,
      previousPrice: 0,
      currency: 'INR',
      notes: '',
      lastChecked: '2026-01-02',
    },
  ]

  it('disables mixed-currency aggregates, benchmark, and price sort when ALL spans >1 currency', () => {
    const filtered = filterAndSortPriceEntries(sampleMixed, '', 'ALL', 'price-asc')
    assert.strictEqual(filtered.isMixedCurrency, true)
    assert.strictEqual(filtered.effectiveSort, 'recent')
    // Chronological order keeps 2026-01-02 first rather than USD 40 < INR 3500
    assert.strictEqual(filtered.entries[0].id, '2')

    const stats = analyzeCompetitorMarket(filtered.entries, 'ALL')
    assert.strictEqual(stats.canAggregate, false)
    assert.strictEqual(stats.avg, null)
    assert.strictEqual(stats.min, null)
    assert.strictEqual(stats.spread, null)

    const benchmark = computeCompetitorBenchmark('45', filtered.entries, stats)
    assert.strictEqual(benchmark, null)
  })

  it('computes accurate single-currency stats and guards avg === 0 and previousPrice === 0', () => {
    const zeroAvgEntries: PriceEntry[] = [
      {
        id: 'z1',
        competitor: 'FreeCo',
        product: 'Free',
        currentPrice: 0,
        previousPrice: 0,
        currency: 'USD',
        notes: '',
        lastChecked: '2026-01-01',
      },
    ]
    const zeroStats = analyzeCompetitorMarket(zeroAvgEntries, 'USD')
    assert.strictEqual(zeroStats.canAggregate, true)
    assert.strictEqual(zeroStats.avg, 0)

    const bench = computeCompetitorBenchmark('10', zeroAvgEntries, zeroStats)
    assert.ok(bench !== null)
    assert.strictEqual(bench.pctFromAvg, null) // No Infinity%

    // Zero baseline change -> N/A, not 0.0%
    const zeroBaseChange = calculatePriceChange(50, 0)
    assert.strictEqual(zeroBaseChange.diff, 50)
    assert.strictEqual(zeroBaseChange.pct, null)
    assert.strictEqual(formatChangePercentLabel(zeroBaseChange), 'N/A')
  })

  it('rejects negative/non-finite previousPrice and malformed localStorage payloads', () => {
    const negPrev = validateNewPriceEntry({
      competitor: 'Acme',
      product: 'Widget',
      currentPrice: '20',
      previousPrice: '-5',
      currency: 'USD',
      notes: '',
    })
    assert.strictEqual(negPrev.success, false)

    const infCurr = validateNewPriceEntry({
      competitor: 'Acme',
      product: 'Widget',
      currentPrice: 'Infinity',
      previousPrice: '',
      currency: 'USD',
      notes: '',
    })
    assert.strictEqual(infCurr.success, false)

    const fallback: PriceEntry[] = [sampleMixed[0]]
    assert.deepStrictEqual(parseStoredPricingEntries('not-json', fallback), fallback)
    assert.deepStrictEqual(parseStoredPricingEntries('{"bad":true}', fallback), fallback)
    assert.deepStrictEqual(
      parseStoredPricingEntries('[{"id":"x","competitor":"A","product":"P","currentPrice":-5}]', fallback),
      fallback,
    )
  })
})

describe('Ecommerce VAT & Import Calculator Regression Tests', () => {
  it('separates supplier currency from destination tax rules without mixing symbols', () => {
    const res = calculateVatImport({
      supplierCurrencyCode: 'EUR',
      unitCost: 20,
      quantity: 100,
      shippingCost: 400,
      insuranceCost: 100,
      countryCode: 'UK',
      vatRate: 20,
      dutyRate: 10,
      clearanceFee: 50,
      targetRetailPrice: 50,
    })
    assert.strictEqual(res.success, true)
    const d = res.data!
    assert.strictEqual(d.currency.code, 'EUR')
    assert.strictEqual(d.currency.symbol, '€')
    assert.strictEqual(d.dutyBasis, 'CIF')
    assert.strictEqual(d.totalGoodsFOB, 2000)
    assert.strictEqual(d.customsAssessableValue, 2500)
    assert.strictEqual(d.dutyAmount, 250)
    // baseBeforeVat = 2500 + 250 + 50 = 2800; VAT 20% = 560; total = 3360
    assert.strictEqual(d.vatAmount, 560)
    assert.strictEqual(d.totalLandedCost, 3360)
  })

  it('uses FOB customs-duty basis for US imports instead of CIF', () => {
    const res = calculateVatImport({
      supplierCurrencyCode: 'USD',
      unitCost: 20,
      quantity: 100,
      shippingCost: 500,
      insuranceCost: 100,
      countryCode: 'US',
      vatRate: 0,
      dutyRate: 10,
      clearanceFee: 100,
      targetRetailPrice: 50,
    })
    assert.strictEqual(res.success, true)
    const d = res.data!
    assert.strictEqual(d.dutyBasis, 'FOB')
    assert.strictEqual(d.totalGoodsFOB, 2000)
    assert.strictEqual(d.customsAssessableValue, 2000)
    // 10% of FOB (2000) = 200, NOT 10% of CIF (2600 = 260)
    assert.strictEqual(d.dutyAmount, 200)
    // total = 2000 + 600 + 200 + 100 = 2900
    assert.strictEqual(d.totalLandedCost, 2900)
  })

  it('rejects out-of-range rates and negative/non-finite inputs rather than silently clamping', () => {
    assert.strictEqual(
      calculateVatImport({
        supplierCurrencyCode: 'USD',
        unitCost: 25,
        quantity: 100,
        shippingCost: 100,
        insuranceCost: 0,
        countryCode: 'UK',
        vatRate: 150,
        dutyRate: 10,
        clearanceFee: 0,
        targetRetailPrice: 50,
      }).success,
      false,
    )
    assert.strictEqual(
      calculateVatImport({
        supplierCurrencyCode: 'USD',
        unitCost: -10,
        quantity: 100,
        shippingCost: 100,
        insuranceCost: 0,
        countryCode: 'UK',
        vatRate: 20,
        dutyRate: 10,
        clearanceFee: 0,
        targetRetailPrice: 50,
      }).success,
      false,
    )
    assert.strictEqual(
      calculateVatImport({
        supplierCurrencyCode: 'USD',
        unitCost: 25,
        quantity: 1.5,
        shippingCost: 100,
        insuranceCost: 0,
        countryCode: 'UK',
        vatRate: 20,
        dutyRate: 10,
        clearanceFee: 0,
        targetRetailPrice: 50,
      }).success,
      false,
    )
  })
})

describe('Salary Calculator Option A Regression Tests', () => {
  it('preserves Option A worked example math exactly (Gross = Basic + HRA + Other Allowances)', () => {
    const res = calculateSalaryBreakdown({
      annualCTC: 600000,
      basicPercent: 50,
      hraPercent: 50,
      monthlyOtherAllowances: 5000,
      employeePFPercent: 12,
      monthlyProfessionalTax: 200,
    })
    assert.strictEqual(res.success, true)
    const d = res.data!
    assert.strictEqual(d.monthlyBasic, 25000)
    assert.strictEqual(d.monthlyHRA, 12500)
    assert.strictEqual(d.monthlyGrossSalary, 42500)
    assert.strictEqual(d.monthlyEmployeePF, 3000)
    assert.strictEqual(d.estimatedMonthlyTakeHome, 39300)
    assert.strictEqual(d.exceedsCTC, false)
  })

  it('flags exceedsCTC when Gross exceeds CTC and rejects non-finite/overflow inputs', () => {
    const over = calculateSalaryBreakdown({
      annualCTC: 600000,
      basicPercent: 80,
      hraPercent: 50, // 80% + 40% = 120% -> Gross 720,000 > CTC 600,000
      monthlyOtherAllowances: 0,
      employeePFPercent: 12,
      monthlyProfessionalTax: 200,
    })
    assert.strictEqual(over.success, true)
    assert.strictEqual(over.data!.annualGrossSalary, 720000)
    assert.strictEqual(over.data!.exceedsCTC, true)

    assert.strictEqual(
      calculateSalaryBreakdown({
        annualCTC: Infinity,
        basicPercent: 50,
        hraPercent: 50,
        monthlyOtherAllowances: 0,
        employeePFPercent: 12,
        monthlyProfessionalTax: 200,
      }).success,
      false,
    )

    assert.strictEqual(
      calculateSalaryBreakdown({
        annualCTC: 1e308,
        basicPercent: 100,
        hraPercent: 100,
        monthlyOtherAllowances: 0,
        employeePFPercent: 12,
        monthlyProfessionalTax: 200,
      }).success,
      false,
    )
  })
})
