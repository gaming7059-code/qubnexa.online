export interface PriceEntry {
  id: string
  competitor: string
  product: string
  currentPrice: number
  previousPrice: number
  currency: string
  notes: string
  lastChecked: string
}

export interface CurrencyMeta {
  code: string
  symbol: string
}

export type PricingSortMode = 'price-asc' | 'price-desc' | 'change' | 'recent'

export interface CompetitorMarketStats {
  count: number
  canAggregate: boolean
  isMixedCurrency: boolean
  currencyCode: string | null
  currencySymbol: string
  currenciesPresent: string[]
  min: number | null
  max: number | null
  avg: number | null
  spread: number | null
  lowestCompetitor: string
}

export interface CompetitorBenchmark {
  price: number
  currencyCode: string
  currencySymbol: string
  diffFromAvg: number
  pctFromAvg: number | null
  cheaperThanCount: number
  rank: number
  total: number
}

export interface PriceChangeMetrics {
  diff: number
  pct: number | null
}

export const TRACKER_CURRENCIES: readonly CurrencyMeta[] = [
  { code: 'USD', symbol: '$' },
  { code: 'EUR', symbol: '€' },
  { code: 'GBP', symbol: '£' },
  { code: 'INR', symbol: '₹' },
  { code: 'CAD', symbol: 'CA$' },
  { code: 'AUD', symbol: 'A$' },
]

export function getTrackerCurrencySymbol(code: string): string {
  return TRACKER_CURRENCIES.find((c) => c.code === code)?.symbol ?? `${code} `
}

function isValidPriceEntry(value: unknown): value is PriceEntry {
  if (!value || typeof value !== 'object') return false
  const e = value as Record<string, unknown>
  return (
    typeof e.id === 'string' &&
    e.id.length > 0 &&
    typeof e.competitor === 'string' &&
    e.competitor.trim().length > 0 &&
    typeof e.product === 'string' &&
    e.product.trim().length > 0 &&
    typeof e.currentPrice === 'number' &&
    Number.isFinite(e.currentPrice) &&
    e.currentPrice >= 0 &&
    typeof e.previousPrice === 'number' &&
    Number.isFinite(e.previousPrice) &&
    e.previousPrice >= 0 &&
    typeof e.currency === 'string' &&
    e.currency.trim().length > 0 &&
    typeof e.notes === 'string' &&
    typeof e.lastChecked === 'string'
  )
}

export function parseStoredPricingEntries(raw: string | null, fallback: PriceEntry[]): PriceEntry[] {
  if (!raw) return fallback
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return fallback
    const valid = parsed.filter(isValidPriceEntry)
    return valid.length === parsed.length ? valid : fallback
  } catch {
    return fallback
  }
}

export function validateNewPriceEntry(input: {
  competitor: string
  product: string
  currentPrice: string
  previousPrice: string
  currency: string
  notes: string
}): { success: true; data: { competitor: string; product: string; currentPrice: number; previousPrice: number; currency: string; notes: string } } | { success: false; error: string } {
  const cleanComp = input.competitor.trim()
  const cleanProd = input.product.trim()
  if (!cleanComp) {
    return { success: false, error: 'Please enter a competitor or company name.' }
  }
  if (!cleanProd) {
    return { success: false, error: 'Please enter the product or tier name.' }
  }

  const trimmedCurr = input.currentPrice.trim()
  const numCurr = trimmedCurr === '' ? NaN : Number(trimmedCurr)
  if (!Number.isFinite(numCurr) || numCurr < 0) {
    return { success: false, error: 'Please enter a valid non-negative current price.' }
  }

  const trimmedPrev = input.previousPrice.trim()
  let numPrev = numCurr
  if (trimmedPrev !== '') {
    numPrev = Number(trimmedPrev)
    if (!Number.isFinite(numPrev) || numPrev < 0) {
      return { success: false, error: 'Please enter a valid non-negative previous baseline price.' }
    }
  }

  return {
    success: true,
    data: {
      competitor: cleanComp,
      product: cleanProd,
      currentPrice: numCurr,
      previousPrice: numPrev,
      currency: input.currency,
      notes: input.notes.trim(),
    },
  }
}

export function calculatePriceChange(currentPrice: number, previousPrice: number): PriceChangeMetrics {
  const diff = currentPrice - previousPrice
  const pct = previousPrice > 0 ? (diff / previousPrice) * 100 : null
  return { diff, pct }
}

export function formatChangePercentLabel(change: PriceChangeMetrics): string {
  if (change.diff === 0) return '0.0%'
  if (change.pct === null) return 'N/A'
  return `${change.pct > 0 ? '+' : ''}${change.pct.toFixed(1)}%`
}

export function filterAndSortPriceEntries(
  entries: PriceEntry[],
  searchQuery: string,
  selectedCurrency: string,
  sortBy: PricingSortMode,
): { entries: PriceEntry[]; isMixedCurrency: boolean; effectiveSort: PricingSortMode } {
  const q = searchQuery.toLowerCase()
  const filtered = entries.filter((item) => {
    const matchesSearch =
      item.competitor.toLowerCase().includes(q) ||
      item.product.toLowerCase().includes(q) ||
      item.notes.toLowerCase().includes(q)
    const matchesCurr = selectedCurrency === 'ALL' || item.currency === selectedCurrency
    return matchesSearch && matchesCurr
  })

  const uniqueCurrencies = Array.from(new Set(filtered.map((item) => item.currency)))
  const isMixedCurrency = uniqueCurrencies.length > 1

  // Mixed-currency price sorting compares unrelated units ($49 vs ₹4000); force chronological order.
  const effectiveSort: PricingSortMode = isMixedCurrency && sortBy !== 'recent' ? 'recent' : sortBy

  const sorted = [...filtered].sort((a, b) => {
    if (effectiveSort === 'price-asc') return a.currentPrice - b.currentPrice
    if (effectiveSort === 'price-desc') return b.currentPrice - a.currentPrice
    if (effectiveSort === 'change') {
      return a.currentPrice - a.previousPrice - (b.currentPrice - b.previousPrice)
    }
    return new Date(b.lastChecked).getTime() - new Date(a.lastChecked).getTime()
  })

  return { entries: sorted, isMixedCurrency, effectiveSort }
}

export function analyzeCompetitorMarket(
  filteredEntries: PriceEntry[],
  selectedCurrency: string,
): CompetitorMarketStats {
  const currenciesPresent = Array.from(new Set(filteredEntries.map((e) => e.currency)))
  const fallbackCode = selectedCurrency !== 'ALL' ? selectedCurrency : (currenciesPresent[0] ?? null)

  if (filteredEntries.length === 0) {
    return {
      count: 0,
      canAggregate: false,
      isMixedCurrency: false,
      currencyCode: fallbackCode,
      currencySymbol: fallbackCode ? getTrackerCurrencySymbol(fallbackCode) : '',
      currenciesPresent,
      min: null,
      max: null,
      avg: null,
      spread: null,
      lowestCompetitor: 'None',
    }
  }

  if (currenciesPresent.length > 1) {
    return {
      count: filteredEntries.length,
      canAggregate: false,
      isMixedCurrency: true,
      currencyCode: null,
      currencySymbol: '',
      currenciesPresent,
      min: null,
      max: null,
      avg: null,
      spread: null,
      lowestCompetitor: 'Filter to 1 currency',
    }
  }

  const activeCurrency = currenciesPresent[0]
  const symbol = getTrackerCurrencySymbol(activeCurrency)
  const prices = filteredEntries.map((e) => e.currentPrice)
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  const sum = prices.reduce((a, b) => a + b, 0)
  const avg = sum / prices.length
  const lowestItem = filteredEntries.find((e) => e.currentPrice === min)

  return {
    count: filteredEntries.length,
    canAggregate: true,
    isMixedCurrency: false,
    currencyCode: activeCurrency,
    currencySymbol: symbol,
    currenciesPresent,
    min,
    max,
    avg,
    spread: max - min,
    lowestCompetitor: lowestItem ? `${lowestItem.competitor} (${symbol}${min.toFixed(2)})` : 'None',
  }
}

export function computeCompetitorBenchmark(
  myPriceRaw: string,
  filteredEntries: PriceEntry[],
  stats: CompetitorMarketStats,
): CompetitorBenchmark | null {
  if (!stats.canAggregate || stats.avg === null || !stats.currencyCode) return null

  const trimmed = myPriceRaw.trim()
  const val = trimmed === '' ? NaN : Number(trimmed)
  if (!Number.isFinite(val) || val <= 0 || stats.count === 0) return null

  const diffFromAvg = val - stats.avg
  const pctFromAvg = stats.avg > 0 ? (diffFromAvg / stats.avg) * 100 : null
  const cheaperThanCount = filteredEntries.filter((e) => val < e.currentPrice).length
  const rank = filteredEntries.filter((e) => e.currentPrice < val).length + 1

  return {
    price: val,
    currencyCode: stats.currencyCode,
    currencySymbol: stats.currencySymbol,
    diffFromAvg,
    pctFromAvg,
    cheaperThanCount,
    rank,
    total: stats.count + 1,
  }
}
