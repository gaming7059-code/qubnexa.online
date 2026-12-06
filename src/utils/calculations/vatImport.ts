export interface SupplierCurrency {
  code: 'USD' | 'GBP' | 'EUR' | 'CAD' | 'AUD' | 'INR'
  symbol: string
  name: string
}

export interface CountryPreset {
  country: string
  code: string
  vatRate: number
  dutyBasis: 'FOB' | 'CIF'
  description: string
}

export interface CategoryDutyPreset {
  name: string
  dutyRate: number
}

export interface VatImportInput {
  supplierCurrencyCode: SupplierCurrency['code']
  unitCost: number
  quantity: number
  shippingCost: number
  insuranceCost: number
  countryCode: string
  vatRate: number
  dutyRate: number
  clearanceFee: number
  targetRetailPrice: number
}

export interface VatImportBreakdown {
  currency: SupplierCurrency
  country: CountryPreset
  dutyBasis: 'FOB' | 'CIF'
  unitCost: number
  qty: number
  shippingCost: number
  insuranceCost: number
  freightAndInsurance: number
  clearanceFee: number
  dutyRate: number
  vatRate: number
  targetRetailPrice: number
  totalGoodsFOB: number
  cifValue: number
  customsAssessableValue: number
  dutyAmount: number
  baseBeforeVat: number
  vatAmount: number
  totalLandedCost: number
  landedCostPerUnit: number
  dutyPerUnit: number
  vatPerUnit: number
  shippingPerUnit: number
  feesPerUnit: number
  profitPerUnit: number
  profitMarginPct: number
  totalProjectedRevenue: number
  totalProjectedProfit: number
  markupPct: number
  pctGoods: number
  pctShipping: number
  pctDuty: number
  pctVat: number
  pctFees: number
}

export type VatImportResult =
  | { success: true; data: VatImportBreakdown }
  | { success: false; error: string }

export const SUPPLIER_CURRENCIES: readonly SupplierCurrency[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
]

export const COUNTRY_PRESETS: readonly CountryPreset[] = [
  { country: 'United Kingdom', code: 'UK', vatRate: 20.0, dutyBasis: 'CIF', description: 'Standard UK VAT (20%) · CIF duty basis' },
  { country: 'Germany (EU)', code: 'DE', vatRate: 19.0, dutyBasis: 'CIF', description: 'Standard German MwSt (19%) · CIF duty basis' },
  { country: 'France (EU)', code: 'FR', vatRate: 20.0, dutyBasis: 'CIF', description: 'Standard French TVA (20%) · CIF duty basis' },
  { country: 'Spain (EU)', code: 'ES', vatRate: 21.0, dutyBasis: 'CIF', description: 'Standard Spanish IVA (21%) · CIF duty basis' },
  { country: 'Italy (EU)', code: 'IT', vatRate: 22.0, dutyBasis: 'CIF', description: 'Standard Italian IVA (22%) · CIF duty basis' },
  { country: 'United States', code: 'US', vatRate: 0.0, dutyBasis: 'FOB', description: 'No Federal VAT · FOB customs-duty basis' },
  { country: 'Canada', code: 'CA', vatRate: 5.0, dutyBasis: 'CIF', description: 'Federal GST (5%) + Provincial tax · CIF basis' },
  { country: 'Australia', code: 'AU', vatRate: 10.0, dutyBasis: 'CIF', description: 'Australian GST (10%) · CIF duty basis' },
  { country: 'India', code: 'IN', vatRate: 18.0, dutyBasis: 'CIF', description: 'Standard IGST on imports (18%) · CIF basis' },
  { country: 'Custom / Other', code: 'CUSTOM', vatRate: 15.0, dutyBasis: 'CIF', description: 'User-specified VAT / GST rate · CIF basis' },
]

export const DUTY_PRESETS: readonly CategoryDutyPreset[] = [
  { name: 'Custom Rate', dutyRate: 0 },
  { name: 'Computers & Electronics (0.0%)', dutyRate: 0.0 },
  { name: 'Apparel & Clothing (12.0%)', dutyRate: 12.0 },
  { name: 'Footwear & Shoes (17.0%)', dutyRate: 17.0 },
  { name: 'Toys & Board Games (4.7%)', dutyRate: 4.7 },
  { name: 'Beauty & Cosmetics (6.5%)', dutyRate: 6.5 },
  { name: 'Automotive & Motorcycle Parts (3.0%)', dutyRate: 3.0 },
  { name: 'Kitchenware & Stainless Steel (4.0%)', dutyRate: 4.0 },
  { name: 'Jewelry & Watches (5.5%)', dutyRate: 5.5 },
]

export function getSupplierCurrency(code: string): SupplierCurrency {
  return SUPPLIER_CURRENCIES.find((c) => c.code === code) ?? SUPPLIER_CURRENCIES[0]
}

export function getCountryPreset(code: string): CountryPreset {
  return COUNTRY_PRESETS.find((c) => c.code === code) ?? COUNTRY_PRESETS[0]
}

export function calculateVatImport(input: VatImportInput): VatImportResult {
  const {
    supplierCurrencyCode,
    unitCost,
    quantity,
    shippingCost,
    insuranceCost,
    countryCode,
    vatRate,
    dutyRate,
    clearanceFee,
    targetRetailPrice,
  } = input

  if (
    !Number.isFinite(unitCost) ||
    !Number.isFinite(quantity) ||
    !Number.isFinite(shippingCost) ||
    !Number.isFinite(insuranceCost) ||
    !Number.isFinite(vatRate) ||
    !Number.isFinite(dutyRate) ||
    !Number.isFinite(clearanceFee) ||
    !Number.isFinite(targetRetailPrice)
  ) {
    return { success: false, error: 'Please enter valid finite numbers for all import cost fields.' }
  }

  if (unitCost < 0 || shippingCost < 0 || insuranceCost < 0 || clearanceFee < 0 || targetRetailPrice < 0) {
    return { success: false, error: 'Monetary costs and fees cannot be negative.' }
  }

  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10_000_000) {
    return { success: false, error: 'Order quantity must be a whole number between 1 and 10,000,000.' }
  }

  if (vatRate < 0 || vatRate > 100) {
    return { success: false, error: 'Effective VAT / GST rate must be between 0% and 100%.' }
  }

  if (dutyRate < 0 || dutyRate > 100) {
    return { success: false, error: 'Import duty rate must be between 0% and 100%.' }
  }

  const currency = getSupplierCurrency(supplierCurrencyCode)
  const country = getCountryPreset(countryCode)
  const dutyBasis = country.dutyBasis

  const totalGoodsFOB = unitCost * quantity
  const freightAndInsurance = shippingCost + insuranceCost
  const cifValue = totalGoodsFOB + freightAndInsurance

  // US CBP appraises ad valorem duty on transaction/FOB value; UK/EU/AU calculate on CIF.
  const customsAssessableValue = dutyBasis === 'FOB' ? totalGoodsFOB : cifValue
  const dutyAmount = customsAssessableValue * (dutyRate / 100)
  const baseBeforeVat = cifValue + dutyAmount + clearanceFee
  const vatAmount = baseBeforeVat * (vatRate / 100)
  const totalLandedCost = baseBeforeVat + vatAmount

  if (!Number.isFinite(totalLandedCost)) {
    return { success: false, error: 'Calculated values exceed supported numeric precision.' }
  }

  const landedCostPerUnit = totalLandedCost / quantity
  const dutyPerUnit = dutyAmount / quantity
  const vatPerUnit = vatAmount / quantity
  const shippingPerUnit = freightAndInsurance / quantity
  const feesPerUnit = clearanceFee / quantity

  const profitPerUnit = targetRetailPrice - landedCostPerUnit
  const profitMarginPct = targetRetailPrice > 0 ? (profitPerUnit / targetRetailPrice) * 100 : 0
  const totalProjectedRevenue = targetRetailPrice * quantity
  const totalProjectedProfit = profitPerUnit * quantity
  const markupPct = landedCostPerUnit > 0 ? (profitPerUnit / landedCostPerUnit) * 100 : 0

  const pctGoods = totalLandedCost > 0 ? (totalGoodsFOB / totalLandedCost) * 100 : 0
  const pctShipping = totalLandedCost > 0 ? (freightAndInsurance / totalLandedCost) * 100 : 0
  const pctDuty = totalLandedCost > 0 ? (dutyAmount / totalLandedCost) * 100 : 0
  const pctVat = totalLandedCost > 0 ? (vatAmount / totalLandedCost) * 100 : 0
  const pctFees = totalLandedCost > 0 ? (clearanceFee / totalLandedCost) * 100 : 0

  return {
    success: true,
    data: {
      currency,
      country,
      dutyBasis,
      unitCost,
      qty: quantity,
      shippingCost,
      insuranceCost,
      freightAndInsurance,
      clearanceFee,
      dutyRate,
      vatRate,
      targetRetailPrice,
      totalGoodsFOB,
      cifValue,
      customsAssessableValue,
      dutyAmount,
      baseBeforeVat,
      vatAmount,
      totalLandedCost,
      landedCostPerUnit,
      dutyPerUnit,
      vatPerUnit,
      shippingPerUnit,
      feesPerUnit,
      profitPerUnit,
      profitMarginPct,
      totalProjectedRevenue,
      totalProjectedProfit,
      markupPct,
      pctGoods,
      pctShipping,
      pctDuty,
      pctVat,
      pctFees,
    },
  }
}

export function formatImportMoney(amount: number, currency: SupplierCurrency, withGrouping = true): string {
  const sign = amount < 0 ? '-' : ''
  const abs = Math.abs(amount)
  const formatted = withGrouping
    ? abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : abs.toFixed(2)
  return `${sign}${currency.symbol}${formatted}`
}
