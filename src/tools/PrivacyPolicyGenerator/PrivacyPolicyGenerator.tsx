import React, { useState, useMemo } from 'react'
import {
  Copy,
  Check,
  Download,
  Globe,
  Sliders,
  HelpCircle,
  Building2,
  Scale,
} from 'lucide-react'
import { generatePrivacyPolicy } from '../../utils/securitySanitizers'

export const PrivacyPolicyGenerator: React.FC = () => {
  // 1. General Profile
  const [siteName, setSiteName] = useState('My Awesome App')
  const [siteUrl, setSiteUrl] = useState('https://example.com')
  const [companyName, setCompanyName] = useState('Acme Inc.')
  const [contactEmail, setContactEmail] = useState('support@example.com')
  const [jurisdiction, setJurisdiction] = useState('United States & European Union (GDPR / CCPA)')

  // 2. Data Types Collected
  const [collectsName, setCollectsName] = useState(true)
  const [collectsEmail, setCollectsEmail] = useState(true)
  const [collectsPhone, setCollectsPhone] = useState(false)
  const [collectsAddress, setCollectsAddress] = useState(false)
  const [collectsPayment, setCollectsPayment] = useState(true)
  const [collectsIpAddress, setCollectsIpAddress] = useState(true)

  // 3. Cookies & Tracking
  const [usesCookies, setUsesCookies] = useState(true)
  const [usesGoogleAnalytics, setUsesGoogleAnalytics] = useState(true)
  const [usesMarketingPixels, setUsesMarketingPixels] = useState(false)

  // 4. Third-party processors
  const [hasPaymentProcessors, setHasPaymentProcessors] = useState(true)
  const [hasCloudHosting, setHasCloudHosting] = useState(true)
  const [hasEmailService, setHasEmailService] = useState(true)

  // 5. Compliance frameworks
  const [includeGdpr, setIncludeGdpr] = useState(true)
  const [includeCcpa, setIncludeCcpa] = useState(true)
  const [includeCoppa, setIncludeCoppa] = useState(true)

  // 6. UI state
  const [viewFormat, setViewFormat] = useState<'preview' | 'html' | 'markdown'>('preview')
  const [copied, setCopied] = useState(false)

  const effectiveDate = useMemo(() => {
    return new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  }, [])

  // Generated safe Markdown & HTML output
  const { markdown: policyMarkdown, html: policyHtml, validSiteUrl } = useMemo(() => {
    return generatePrivacyPolicy({
      siteName,
      siteUrl,
      companyName,
      contactEmail,
      jurisdiction,
      effectiveDate,
      collectsName,
      collectsEmail,
      collectsPhone,
      collectsAddress,
      collectsPayment,
      collectsIpAddress,
      usesCookies,
      usesGoogleAnalytics,
      usesMarketingPixels,
      hasPaymentProcessors,
      hasCloudHosting,
      hasEmailService,
      includeGdpr,
      includeCcpa,
      includeCoppa,
    })
  }, [
    siteName,
    siteUrl,
    companyName,
    contactEmail,
    jurisdiction,
    effectiveDate,
    collectsName,
    collectsEmail,
    collectsPhone,
    collectsAddress,
    collectsPayment,
    collectsIpAddress,
    usesCookies,
    usesGoogleAnalytics,
    usesMarketingPixels,
    hasPaymentProcessors,
    hasCloudHosting,
    hasEmailService,
    includeGdpr,
    includeCcpa,
    includeCoppa,
  ])

  const currentContent = viewFormat === 'html' ? policyHtml : policyMarkdown

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentContent)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // fallback
    }
  }

  const handleDownload = () => {
    const ext = viewFormat === 'html' ? 'html' : 'md'
    const blob = new Blob([currentContent], {
      type: viewFormat === 'html' ? 'text/html;charset=utf-8' : 'text/markdown;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const slug = siteName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'site'
    link.href = url
    link.download = `privacy-policy-${slug}.${ext}`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="space-y-8">
      {/* 1. Header Toolbar */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[#0c1222] border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-500">
            <Scale className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Privacy Policy & Cookie Compliance Generator
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Generate a legally informed, customizable privacy policy draft supporting GDPR, CCPA/CPRA, and COPPA standards.
            </p>
          </div>
        </div>

        {/* View Format Selector */}
        <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold self-start md:self-auto">
          <button
            type="button"
            onClick={() => setViewFormat('preview')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              viewFormat === 'preview'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Formatted Preview
          </button>
          <button
            type="button"
            onClick={() => setViewFormat('html')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              viewFormat === 'html'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            HTML Code
          </button>
          <button
            type="button"
            onClick={() => setViewFormat('markdown')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              viewFormat === 'markdown'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Markdown (.md)
          </button>
        </div>
      </div>

      {/* 2. Main Config Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Options (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* General Information */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#0c1222] border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <Building2 className="h-4 w-4 text-blue-500" />
              Website & Entity Details
            </h3>

            <div className="space-y-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Website / App Name
                </label>
                <input
                  type="text"
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Website URL
                </label>
                <input
                  type="text"
                  value={siteUrl}
                  onChange={(e) => setSiteUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
                {siteUrl.trim() && !validSiteUrl && (
                  <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                    Enter a valid http:// or https:// URL to include an active link in exported HTML.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Legal Entity / Company Name
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Privacy Contact Email
                </label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Jurisdiction & Governing Law
                </label>
                <input
                  type="text"
                  value={jurisdiction}
                  onChange={(e) => setJurisdiction(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Data Collected Checkboxes */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#0c1222] border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <Sliders className="h-4 w-4 text-purple-500" />
              Types of Data Collected
            </h3>

            <div className="space-y-2 text-xs">
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={collectsName}
                  onChange={(e) => setCollectsName(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                User Full Name & Credentials
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={collectsEmail}
                  onChange={(e) => setCollectsEmail(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                Email Address
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={collectsPhone}
                  onChange={(e) => setCollectsPhone(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                Phone Number
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={collectsAddress}
                  onChange={(e) => setCollectsAddress(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                Physical / Shipping Address
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={collectsPayment}
                  onChange={(e) => setCollectsPayment(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                Payment / Billing Information (Stripe, PayPal)
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={collectsIpAddress}
                  onChange={(e) => setCollectsIpAddress(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                IP Address & Device Logs
              </label>
            </div>
          </div>

          {/* Cookies & Third Parties */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#0c1222] border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <Globe className="h-4 w-4 text-emerald-500" />
              Cookies & Service Providers
            </h3>

            <div className="space-y-2 text-xs">
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={usesCookies}
                  onChange={(e) => setUsesCookies(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                Uses Cookies / Browser Local Storage
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={usesGoogleAnalytics}
                  onChange={(e) => setUsesGoogleAnalytics(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                Web Analytics (Google Analytics, PostHog, Plausible)
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={usesMarketingPixels}
                  onChange={(e) => setUsesMarketingPixels(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                Advertising Pixels (Meta Pixel, Google Ads)
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={hasCloudHosting}
                  onChange={(e) => setHasCloudHosting(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                Cloud Hosting Infrastructure (AWS, Vercel, Cloudflare)
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={hasPaymentProcessors}
                  onChange={(e) => setHasPaymentProcessors(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                Third-Party Payment Gateways (Stripe, PayPal)
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={hasEmailService}
                  onChange={(e) => setHasEmailService(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                Transactional Email Services (Mailchimp, Resend)
              </label>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={includeGdpr}
                    onChange={(e) => setIncludeGdpr(e.target.checked)}
                    className="rounded text-blue-600 focus:ring-blue-500"
                  />
                  Include European GDPR Consumer Rights Clause
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={includeCcpa}
                    onChange={(e) => setIncludeCcpa(e.target.checked)}
                    className="rounded text-blue-600 focus:ring-blue-500"
                  />
                  Include California CCPA / CPRA Consumer Rights Clause
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={includeCoppa}
                    onChange={(e) => setIncludeCoppa(e.target.checked)}
                    className="rounded text-blue-600 focus:ring-blue-500"
                  />
                  Include Children's Online Privacy (COPPA) Protection
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Right Output Panel (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="p-5 rounded-2xl bg-white dark:bg-[#0c1222] border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Generated Privacy Policy Draft
                </h3>
                <p className="text-xs text-slate-400">
                  Instant preview and code export ready for deployment.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="px-3.5 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 hover:bg-blue-100 text-xs font-semibold flex items-center gap-1.5 transition-all"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download .{viewFormat === 'html' ? 'html' : 'md'}
                </button>
              </div>
            </div>

            {/* Content Display */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 max-h-[640px] overflow-y-auto text-xs text-slate-800 dark:text-slate-200 leading-relaxed font-mono">
              {viewFormat === 'preview' ? (
                <div className="font-sans space-y-4">
                  {policyMarkdown.split('\n\n').map((para, i) => {
                    if (para.startsWith('# ')) {
                      return (
                        <h1 key={i} className="text-lg font-bold text-slate-900 dark:text-white border-b pb-2">
                          {para.replace('# ', '')}
                        </h1>
                      )
                    }
                    if (para.startsWith('## ')) {
                      return (
                        <h2 key={i} className="text-base font-bold text-slate-900 dark:text-white pt-2 border-b pb-1">
                          {para.replace('## ', '')}
                        </h2>
                      )
                    }
                    if (para.startsWith('### ')) {
                      return (
                        <h3 key={i} className="text-sm font-semibold text-slate-800 dark:text-slate-200 pt-1">
                          {para.replace('### ', '')}
                        </h3>
                      )
                    }
                    return (
                      <p key={i} className="text-slate-700 dark:text-slate-300">
                        {para}
                      </p>
                    )
                  })}
                </div>
              ) : (
                <pre className="whitespace-pre-wrap break-all">{currentContent}</pre>
              )}
            </div>
          </div>

          {/* Legal Notice */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#050814] border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-start gap-2.5">
            <HelpCircle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
            <p>
              <strong>Disclaimer:</strong> This generator produces a standard reference draft based on common compliance frameworks (GDPR, CCPA, COPPA). It does not substitute for licensed legal counsel tailored to your specific commercial operations or cross-border data transfer mechanisms.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default PrivacyPolicyGenerator
