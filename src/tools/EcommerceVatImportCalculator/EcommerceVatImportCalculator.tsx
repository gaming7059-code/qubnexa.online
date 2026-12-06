import React, { useState, useMemo } from 'react'
import {
  Calculator,
  FileSpreadsheet,
  Copy,
  Check,
  RefreshCw,
  HelpCircle,
  Layers,
  AlertCircle,
} from 'lucide-react'
import { buildCsvContent, downloadCsvBlob, toCsvNumber } from '../../utils/securitySanitizers'
import {
  COUNTRY_PRESETS,
  DUTY_PRESETS,
  SUPPLIER_CURRENCIES,
  calculateVatImport,
  formatImportMoney,
  getSupplierCurrency,
  type SupplierCurrency,
} from '../../utils/calculations/vatImport'

const parseStrictInput = (raw: string): number => (raw.trim() === '' ? NaN : Number(raw))

export const EcommerceVatImportCalculator: React.FC = () => {
  // Inputs (kept as strings for numeric fields so invalid/negative/empty values fail validation instead of silently coercing)
  const [supplierCurrencyCode, setSupplierCurrencyCode] = useState<SupplierCurrency['code']>('USD')
  const [unitCost, setUnitCost] = useState<string>('25')
  const [quantity, setQuantity] = useState<string>('500')
  const [shippingCost, setShippingCost] = useState<string>('1200')
  const [insuranceCost, setInsuranceCost] = useState<string>('85')
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>('UK')
  const [customVatRate, setCustomVatRate] = useState<string>('20')
  const [selectedDutyCategory, setSelectedDutyCategory] = useState<string>('Apparel & Clothing (12.0%)')
  const [dutyRate, setDutyRate] = useState<string>('12')
  const [clearanceFee, setClearanceFee] = useState<string>('150')
  const [targetRetailPrice, setTargetRetailPrice] = useState<string>('69.99')
  const [isCopied, setIsCopied] = useState<boolean>(false)

  const supplierCurrency = useMemo(
    () => getSupplierCurrency(supplierCurrencyCode),
    [supplierCurrencyCode],
  )

  // Handle Country Selection (destination tax rules remain independent of supplier invoice currency)
  const handleCountryChange = (code: string) => {
    setSelectedCountryCode(code)
    const p = COUNTRY_PRESETS.find((c) => c.code === code)
    if (p) {
      setCustomVatRate(String(p.vatRate))
    }
  }

  // Handle Duty Category Selection
  const handleDutyCategoryChange = (catName: string) => {
    setSelectedDutyCategory(catName)
    const p = DUTY_PRESETS.find((d) => d.name === catName)
    if (p && p.name !== 'Custom Rate') {
      setDutyRate(String(p.dutyRate))
    }
  }

  // Validated Calculations
  const calcResult = useMemo(
    () =>
      calculateVatImport({
        supplierCurrencyCode,
        unitCost: parseStrictInput(unitCost),
        quantity: parseStrictInput(quantity),
        shippingCost: parseStrictInput(shippingCost),
        insuranceCost: parseStrictInput(insuranceCost),
        countryCode: selectedCountryCode,
        vatRate: parseStrictInput(customVatRate),
        dutyRate: parseStrictInput(dutyRate),
        clearanceFee: parseStrictInput(clearanceFee),
        targetRetailPrice: parseStrictInput(targetRetailPrice),
      }),
    [
      supplierCurrencyCode,
      unitCost,
      quantity,
      shippingCost,
      insuranceCost,
      selectedCountryCode,
      customVatRate,
      dutyRate,
      clearanceFee,
      targetRetailPrice,
    ],
  )

  const calc = calcResult.success ? calcResult.data : null

  const handleCopySummary = () => {
    if (!calc) return
    const cur = calc.currency
    let text = `QUBNEXA Ecommerce Landed Cost & VAT Estimate (${cur.code})\n`
    text += `Supplier Currency: ${cur.code} | Destination: ${calc.country.country} (Duty Basis: ${calc.dutyBasis}, VAT: ${calc.vatRate}%, Duty: ${calc.dutyRate}%)\n`
    text += `Quantity: ${calc.qty} units | Unit FOB Cost: ${formatImportMoney(calc.unitCost, cur, false)}\n\n`
    text += `• Total Goods (FOB): ${formatImportMoney(calc.totalGoodsFOB, cur, false)}\n`
    text += `• Freight & Insurance: ${formatImportMoney(calc.freightAndInsurance, cur, false)}\n`
    text += `• Customs Duty (${calc.dutyBasis} basis): ${formatImportMoney(calc.dutyAmount, cur, false)} (${calc.dutyRate}%)\n`
    text += `• Customs Handling Fees: ${formatImportMoney(calc.clearanceFee, cur, false)}\n`
    text += `• Import VAT / GST: ${formatImportMoney(calc.vatAmount, cur, false)} (${calc.vatRate}%)\n`
    text += `--------------------------------------\n`
    text += `TOTAL CASH LANDED COST (EST.): ${formatImportMoney(calc.totalLandedCost, cur, false)}\n`
    text += `LANDED COST PER UNIT: ${formatImportMoney(calc.landedCostPerUnit, cur, false)}\n`
    text += `Target Retail Price: ${formatImportMoney(calc.targetRetailPrice, cur, false)}\n`
    text += `Projected Profit / Unit: ${formatImportMoney(calc.profitPerUnit, cur, false)} (${calc.profitMarginPct.toFixed(1)}% margin)\n`

    navigator.clipboard.writeText(text).then(() => {
      setIsCopied(true)
      setTimeout(() => setIsCopied(false), 2000)
    })
  }

  const handleExportCSV = () => {
    if (!calc) return
    const code = calc.currency.code
    const headers = ['Cost Component', `Total Amount (${code})`, `Per Unit (${code})`, '% of Total Landed Cost']
    const rows = [
      ['Product Goods (FOB)', toCsvNumber(calc.totalGoodsFOB), toCsvNumber(calc.unitCost), `${calc.pctGoods.toFixed(1)}%`],
      ['Freight & Cargo Insurance', toCsvNumber(calc.freightAndInsurance), toCsvNumber(calc.shippingPerUnit), `${calc.pctShipping.toFixed(1)}%`],
      [`Customs Assessable Value (${calc.dutyBasis} basis)`, toCsvNumber(calc.customsAssessableValue), toCsvNumber(calc.customsAssessableValue / calc.qty), '—'],
      [`Customs Duty (${calc.dutyRate}% of ${calc.dutyBasis})`, toCsvNumber(calc.dutyAmount), toCsvNumber(calc.dutyPerUnit), `${calc.pctDuty.toFixed(1)}%`],
      ['Brokerage & Handling Fees', toCsvNumber(calc.clearanceFee), toCsvNumber(calc.feesPerUnit), `${calc.pctFees.toFixed(1)}%`],
      [`Import VAT / GST (${calc.vatRate}%)`, toCsvNumber(calc.vatAmount), toCsvNumber(calc.vatPerUnit), `${calc.pctVat.toFixed(1)}%`],
      ['TOTAL CASH LANDED COST (ESTIMATE)', toCsvNumber(calc.totalLandedCost), toCsvNumber(calc.landedCostPerUnit), '100.0%'],
      ['TARGET RETAIL PRICE', toCsvNumber(calc.totalProjectedRevenue), toCsvNumber(calc.targetRetailPrice), '—'],
      ['PROJECTED NET PROFIT', toCsvNumber(calc.totalProjectedProfit), toCsvNumber(calc.profitPerUnit), `${calc.profitMarginPct.toFixed(1)}% margin`],
    ]

    const csvContent = buildCsvContent(headers, rows)
    downloadCsvBlob(csvContent, `qubnexa-landed-cost-quote-${new Date().toISOString().split('T')[0]}.csv`)
  }

  const handleReset = () => {
    setSupplierCurrencyCode('USD')
    setUnitCost('25')
    setQuantity('500')
    setShippingCost('1200')
    setInsuranceCost('85')
    setSelectedCountryCode('UK')
    setCustomVatRate('20')
    setSelectedDutyCategory('Apparel & Clothing (12.0%)')
    setDutyRate('12')
    setClearanceFee('150')
    setTargetRetailPrice('69.99')
  }

  return (
    <div className="space-y-6">
      {/* 1. Key Metric Cards */}
      {!calcResult.success && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/80 text-xs text-red-700 dark:text-red-300 flex items-center gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{calcResult.error}</span>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="xw-panel p-4 flex flex-col justify-between">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Total Cash Landed Outlay
          </span>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {calc ? formatImportMoney(calc.totalLandedCost, calc.currency) : '—'}
          </div>
          <span className="text-[11px] text-slate-400 mt-1">
            {calc
              ? `Est. for ${calc.qty} units (${calc.currency.code}${calc.vatAmount > 0 ? ', incl. VAT' : ''})`
              : 'Fix invalid input above'}
          </span>
        </div>

        <div className="xw-panel p-4 flex flex-col justify-between">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Landed Cost / Unit</span>
          <div className="text-2xl font-bold text-blue-600 dark:text-cyan-400 mt-1">
            {calc ? formatImportMoney(calc.landedCostPerUnit, calc.currency) : '—'}
          </div>
          <span className="text-[11px] text-slate-400 mt-1">
            {calc ? `FOB: ${formatImportMoney(calc.unitCost, calc.currency, false)} / unit` : 'Invalid input'}
          </span>
        </div>

        <div className="xw-panel p-4 flex flex-col justify-between">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Est. Profit / Unit</span>
          <div
            className={`text-2xl font-bold mt-1 ${
              calc && calc.profitPerUnit >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {calc ? formatImportMoney(calc.profitPerUnit, calc.currency) : '—'}
          </div>
          <span className="text-[11px] text-slate-400 mt-1">
            {calc ? `${calc.profitMarginPct.toFixed(1)}% est. margin` : 'Invalid input'}
          </span>
        </div>

        <div className="xw-panel p-4 flex flex-col justify-between">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Projected Profit (Est.)</span>
          <div
            className={`text-2xl font-bold mt-1 ${
              calc && calc.totalProjectedProfit >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {calc ? formatImportMoney(calc.totalProjectedProfit, calc.currency) : '—'}
          </div>
          <span className="text-[11px] text-slate-400 mt-1">
            {calc ? `At ${formatImportMoney(calc.targetRetailPrice, calc.currency, false)} retail` : 'Invalid input'}
          </span>
        </div>
      </div>

      {/* 2. Visual Cost Breakdown Stack */}
      {calc && (
        <div className="xw-panel p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-blue-600 dark:text-[#00DFFF]" />
              <span>Estimated Landed Cost Composition</span>
            </span>
            <span className="font-mono text-slate-500">
              Total ({calc.currency.code}): {formatImportMoney(calc.totalLandedCost, calc.currency)}
            </span>
          </div>

          {/* Stacked Percentage Bar */}
          <div className="h-4 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex shadow-inner">
            <div
              style={{ width: `${calc.pctGoods}%` }}
              className="bg-blue-600 dark:bg-cyan-500"
              title={`Product Goods: ${calc.pctGoods.toFixed(1)}%`}
            />
            <div
              style={{ width: `${calc.pctShipping}%` }}
              className="bg-sky-500"
              title={`Freight & Insurance: ${calc.pctShipping.toFixed(1)}%`}
            />
            <div
              style={{ width: `${calc.pctDuty}%` }}
              className="bg-amber-500"
              title={`Customs Duty: ${calc.pctDuty.toFixed(1)}%`}
            />
            <div
              style={{ width: `${calc.pctVat}%` }}
              className="bg-purple-600"
              title={`Import VAT / GST: ${calc.pctVat.toFixed(1)}%`}
            />
            <div
              style={{ width: `${calc.pctFees}%` }}
              className="bg-emerald-600"
              title={`Port & Clearance Fees: ${calc.pctFees.toFixed(1)}%`}
            />
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600 dark:text-slate-400 pt-1">
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-600 dark:bg-cyan-500" />
              <span>Goods ({calc.pctGoods.toFixed(1)}%)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
              <span>Freight ({calc.pctShipping.toFixed(1)}%)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              <span>Duty ({calc.pctDuty.toFixed(1)}%)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-purple-600" />
              <span>VAT / GST ({calc.pctVat.toFixed(1)}%)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
              <span>Brokerage ({calc.pctFees.toFixed(1)}%)</span>
            </div>
          </div>
        </div>
      )}

      {/* 3. Calculator Inputs Grid */}
      <div className="xw-panel p-4 sm:p-5 space-y-4">
        <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-blue-600 dark:text-[#00DFFF]" />
            <span>Order, Shipping & Tax Parameters</span>
          </span>
          <button
            type="button"
            onClick={handleReset}
            className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 flex items-center gap-1"
            title="Reset defaults"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {/* Supplier Cost Currency */}
          <div className="space-y-1">
            <label htmlFor="supplier-currency" className="font-semibold text-slate-700 dark:text-slate-300">
              Supplier / Quote Currency
            </label>
            <select
              id="supplier-currency"
              value={supplierCurrencyCode}
              onChange={(e) => setSupplierCurrencyCode(e.target.value as SupplierCurrency['code'])}
              className="xw-input py-2 text-xs font-medium w-full"
              aria-label="Supplier Currency"
            >
              {SUPPLIER_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol}) — {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Unit Cost */}
          <div className="space-y-1">
            <label htmlFor="unit-cost" className="font-semibold text-slate-700 dark:text-slate-300">
              Product FOB Cost / Unit ({supplierCurrency.symbol})
            </label>
            <input
              id="unit-cost"
              type="number"
              step="0.01"
              min="0"
              value={unitCost}
              onChange={(e) => setUnitCost(e.target.value)}
              className="xw-input py-2 text-xs font-mono font-bold w-full"
              aria-label={`Unit Cost in ${supplierCurrency.code}`}
            />
          </div>

          {/* Quantity */}
          <div className="space-y-1">
            <label htmlFor="order-qty" className="font-semibold text-slate-700 dark:text-slate-300">
              Order Quantity (Units)
            </label>
            <input
              id="order-qty"
              type="number"
              min="1"
              step="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="xw-input py-2 text-xs font-mono font-bold w-full"
              aria-label="Order Quantity"
            />
          </div>

          {/* Shipping Cost */}
          <div className="space-y-1">
            <label htmlFor="shipping-cost" className="font-semibold text-slate-700 dark:text-slate-300">
              Total Freight / Shipping ({supplierCurrency.symbol})
            </label>
            <input
              id="shipping-cost"
              type="number"
              step="0.01"
              min="0"
              value={shippingCost}
              onChange={(e) => setShippingCost(e.target.value)}
              className="xw-input py-2 text-xs font-mono font-bold w-full"
              aria-label="Shipping Cost"
            />
          </div>

          {/* Insurance Cost */}
          <div className="space-y-1">
            <label htmlFor="insurance-cost" className="font-semibold text-slate-700 dark:text-slate-300">
              Cargo Insurance ({supplierCurrency.symbol})
            </label>
            <input
              id="insurance-cost"
              type="number"
              step="0.01"
              min="0"
              value={insuranceCost}
              onChange={(e) => setInsuranceCost(e.target.value)}
              className="xw-input py-2 text-xs font-mono font-bold w-full"
              aria-label="Insurance Cost"
            />
          </div>

          {/* Destination Country / VAT Preset */}
          <div className="space-y-1">
            <label htmlFor="country-preset" className="font-semibold text-slate-700 dark:text-slate-300">
              Destination Tax &amp; Duty Rule
            </label>
            <select
              id="country-preset"
              value={selectedCountryCode}
              onChange={(e) => handleCountryChange(e.target.value)}
              className="xw-input py-2 text-xs font-medium w-full"
              aria-label="Destination Country"
            >
              {COUNTRY_PRESETS.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.country} ({c.vatRate}% VAT · {c.dutyBasis})
                </option>
              ))}
            </select>
          </div>

          {/* Custom VAT Rate */}
          <div className="space-y-1">
            <label htmlFor="vat-rate" className="font-semibold text-slate-700 dark:text-slate-300">
              Effective VAT / GST Rate (%)
            </label>
            <input
              id="vat-rate"
              type="number"
              step="0.1"
              min="0"
              max="100"
              value={customVatRate}
              onChange={(e) => setCustomVatRate(e.target.value)}
              className="xw-input py-2 text-xs font-mono font-bold w-full"
              aria-label="VAT Rate percentage"
            />
          </div>

          {/* Duty Category Preset */}
          <div className="space-y-1">
            <label htmlFor="duty-preset" className="font-semibold text-slate-700 dark:text-slate-300">
              Product Category Duty Preset
            </label>
            <select
              id="duty-preset"
              value={selectedDutyCategory}
              onChange={(e) => handleDutyCategoryChange(e.target.value)}
              className="xw-input py-2 text-xs font-medium w-full"
              aria-label="Product Duty Category Preset"
            >
              {DUTY_PRESETS.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          {/* Duty Rate % */}
          <div className="space-y-1">
            <label htmlFor="duty-rate" className="font-semibold text-slate-700 dark:text-slate-300">
              Import Duty Rate (%)
            </label>
            <input
              id="duty-rate"
              type="number"
              step="0.1"
              min="0"
              max="100"
              value={dutyRate}
              onChange={(e) => {
                setSelectedDutyCategory('Custom Rate')
                setDutyRate(e.target.value)
              }}
              className="xw-input py-2 text-xs font-mono font-bold w-full"
              aria-label="Duty Rate percentage"
            />
          </div>

          {/* Customs Brokerage / Port Fees */}
          <div className="space-y-1">
            <label htmlFor="clearance-fee" className="font-semibold text-slate-700 dark:text-slate-300">
              Customs Brokerage &amp; Port Fees ({supplierCurrency.symbol})
            </label>
            <input
              id="clearance-fee"
              type="number"
              step="0.01"
              min="0"
              value={clearanceFee}
              onChange={(e) => setClearanceFee(e.target.value)}
              className="xw-input py-2 text-xs font-mono font-bold w-full"
              aria-label="Clearance Fee"
            />
          </div>

          {/* Target Selling Price */}
          <div className="space-y-1">
            <label htmlFor="retail-price" className="font-semibold text-slate-700 dark:text-slate-300">
              Target Retail Selling Price ({supplierCurrency.symbol})
            </label>
            <input
              id="retail-price"
              type="number"
              step="0.01"
              min="0"
              value={targetRetailPrice}
              onChange={(e) => setTargetRetailPrice(e.target.value)}
              className="xw-input py-2 text-xs font-mono font-bold w-full"
              aria-label="Target Retail Selling Price"
            />
          </div>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          All monetary figures are entered and computed consistently in <span className="font-semibold text-slate-700 dark:text-slate-300">{supplierCurrency.code} ({supplierCurrency.symbol})</span>, separate from destination-country tax rules. US presets assess customs duty on <span className="font-semibold">FOB</span> goods value; UK, EU, CA, AU, and IN presets use <span className="font-semibold">CIF</span>.
        </p>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <button
            type="button"
            onClick={handleCopySummary}
            disabled={!calc}
            className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#050814] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5 font-semibold disabled:opacity-50"
            aria-label="Copy Landed Cost Summary"
          >
            {isCopied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{isCopied ? 'Copied' : 'Copy Summary'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            disabled={!calc}
            className="xw-btn-primary px-4 py-1.5 text-xs font-bold rounded-xl flex items-center gap-1.5 disabled:opacity-50"
            aria-label="Export quote to CSV"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 4. Detailed Cost Schedule Table */}
      {calc && (
        <div className="xw-panel overflow-hidden">
          <div className="p-3 bg-slate-50/70 dark:bg-[#050814] border-b border-slate-200/80 dark:border-slate-800 font-bold text-xs text-slate-900 dark:text-white flex flex-wrap items-center justify-between gap-2">
            <span>Estimated Itemized Landed Cost Schedule ({calc.currency.code})</span>
            <span className="text-[11px] font-normal text-slate-500">Destination: {calc.country.description}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#050814] border-b border-slate-200/80 dark:border-slate-800 text-slate-500 font-semibold">
                <tr>
                  <th className="py-2.5 px-3">Component</th>
                  <th className="py-2.5 px-3">Basis / Rate</th>
                  <th className="py-2.5 px-3 text-right">Total ({calc.currency.code})</th>
                  <th className="py-2.5 px-3 text-right">Cost / Unit ({calc.currency.code})</th>
                  <th className="py-2.5 px-3 text-right">Share (%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
                <tr>
                  <td className="py-2.5 px-3 text-slate-900 dark:text-white font-semibold">Product Goods (FOB)</td>
                  <td className="py-2.5 px-3 text-slate-500">
                    {calc.qty} units @ {formatImportMoney(calc.unitCost, calc.currency, false)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono">{formatImportMoney(calc.totalGoodsFOB, calc.currency, false)}</td>
                  <td className="py-2.5 px-3 text-right font-mono">{formatImportMoney(calc.unitCost, calc.currency, false)}</td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-500">{calc.pctGoods.toFixed(1)}%</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-slate-900 dark:text-white font-semibold">Freight &amp; Cargo Insurance</td>
                  <td className="py-2.5 px-3 text-slate-500">Carrier shipment + policy</td>
                  <td className="py-2.5 px-3 text-right font-mono">{formatImportMoney(calc.freightAndInsurance, calc.currency, false)}</td>
                  <td className="py-2.5 px-3 text-right font-mono">{formatImportMoney(calc.shippingPerUnit, calc.currency, false)}</td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-500">{calc.pctShipping.toFixed(1)}%</td>
                </tr>
                <tr className="bg-slate-50/50 dark:bg-slate-900/20 text-slate-700 dark:text-slate-300">
                  <td className="py-2.5 px-3 font-semibold text-blue-700 dark:text-cyan-400">
                    Customs {calc.dutyBasis} Assessable Value
                  </td>
                  <td className="py-2.5 px-3 text-slate-500">
                    {calc.dutyBasis === 'FOB' ? 'Goods FOB value only (US duty rule)' : 'FOB + Shipping + Insurance'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold">
                    {formatImportMoney(calc.customsAssessableValue, calc.currency, false)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold">
                    {formatImportMoney(calc.customsAssessableValue / calc.qty, calc.currency, false)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-500">—</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-slate-900 dark:text-white font-semibold">Customs Import Duty</td>
                  <td className="py-2.5 px-3 text-slate-500">
                    {calc.dutyRate}% of {calc.dutyBasis} value
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-amber-600 dark:text-amber-400">
                    {formatImportMoney(calc.dutyAmount, calc.currency, false)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-amber-600 dark:text-amber-400">
                    {formatImportMoney(calc.dutyPerUnit, calc.currency, false)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-500">{calc.pctDuty.toFixed(1)}%</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-slate-900 dark:text-white font-semibold">Brokerage &amp; Port Clearance Fees</td>
                  <td className="py-2.5 px-3 text-slate-500">Fixed documentation fee</td>
                  <td className="py-2.5 px-3 text-right font-mono">{formatImportMoney(calc.clearanceFee, calc.currency, false)}</td>
                  <td className="py-2.5 px-3 text-right font-mono">{formatImportMoney(calc.feesPerUnit, calc.currency, false)}</td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-500">{calc.pctFees.toFixed(1)}%</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 text-slate-900 dark:text-white font-semibold">Import VAT / GST</td>
                  <td className="py-2.5 px-3 text-slate-500">
                    {calc.vatRate}% on (CIF + Duty + Fees){calc.vatAmount > 0 ? ' · cash outlay (reclaimable if VAT-registered)' : ''}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-purple-600 dark:text-purple-400">
                    {formatImportMoney(calc.vatAmount, calc.currency, false)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-purple-600 dark:text-purple-400">
                    {formatImportMoney(calc.vatPerUnit, calc.currency, false)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-500">{calc.pctVat.toFixed(1)}%</td>
                </tr>
                <tr className="bg-blue-50/50 dark:bg-[#050814] font-bold text-slate-900 dark:text-white border-t border-blue-200 dark:border-blue-900">
                  <td className="py-3 px-3 text-blue-700 dark:text-[#00DFFF]">TOTAL CASH LANDED COST (EST.)</td>
                  <td className="py-3 px-3">All import outlays combined</td>
                  <td className="py-3 px-3 text-right font-mono text-sm text-blue-700 dark:text-[#00DFFF]">
                    {formatImportMoney(calc.totalLandedCost, calc.currency, false)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-sm text-blue-700 dark:text-[#00DFFF]">
                    {formatImportMoney(calc.landedCostPerUnit, calc.currency, false)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono">100.0%</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. Legal Disclaimer */}
      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#050814] border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-start gap-2.5">
        <HelpCircle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold text-slate-700 dark:text-slate-300">
            Important Customs & Tax Planning Notice
          </p>
          <p>
            Calculations provided by this tool are estimates for commercial budgeting and inventory pricing analysis. Official tariff rates depend on exact Harmonized System (HS) code classifications, country-of-origin trade agreements, anti-dumping duties, and port of entry inspections. This tool does not constitute legal or tax advice.
          </p>
        </div>
      </div>
    </div>
  )
}

export default EcommerceVatImportCalculator
