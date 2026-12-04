/**
 * QUBNEXA — Universal Unicode Text Styling Studio Engine
 * Grapheme-aware Unicode transformations preserving emoji, combining marks,
 * and multilingual scripts (Bengali, Arabic, Devanagari, CJK, Cyrillic, Greek, Hebrew, Thai).
 */

import {
  getTextMetrics,
  invertText,
  segmentGraphemes,
  toGlitchUnicode,
} from './textTransform.ts'

export { getTextMetrics, segmentGraphemes }

export type FancyFontCategory =
  | 'Classic'
  | 'Decorative'
  | 'Text Effects'
  | 'Social Media'
  | 'Symbol Decoration'
  | 'International'

export type ScriptSupportKind = 'latin-only' | 'universal'

export interface FancyFontResult {
  output: string
  unsupportedChars: string[]
}

export interface FancyFontStyle {
  id: string
  name: string
  category: FancyFontCategory
  keywords: string[]
  samplePreview: string
  scriptSupport: ScriptSupportKind
  compatibilityNote?: string
  hasScreenReaderWarning?: boolean
  transform: (text: string) => FancyFontResult
}

export interface DecoratorPreset {
  id: string
  name: string
  group: 'Hearts' | 'Stars' | 'Arrows' | 'Flowers' | 'Crowns' | 'Brackets' | 'Lines' | 'Borders'
  prefix: string
  suffix: string
}

export interface CustomStylePreset {
  id: string
  name: string
  baseStyleId: string
  decoratorId: string
  customPrefix: string
  customSuffix: string
  createdAt: number
}

export interface ScriptInspection {
  scripts: string[]
  hasLatin: boolean
  hasNonLatin: boolean
  hasRtl: boolean
}

export interface PlatformLimitCheck {
  id: string
  platform: string
  limit: number
  countMode: 'utf16' | 'graphemes'
  used: number
  remaining: number
  percent: number
  status: 'ok' | 'near' | 'over'
}

export const DEFAULT_SAMPLE_TEXT = 'QUBNEXA Creative Studio ✨ 2026'
export const MAX_STYLING_PREVIEW_CHARS = 8_000

const SCRIPT_UPPER_EXCEPTIONS: Readonly<Record<string, string>> = {
  B: '\u212C', // ℬ
  E: '\u2130', // ℰ
  F: '\u2131', // ℱ
  H: '\u210B', // ℋ
  I: '\u2110', // ℐ
  L: '\u2112', // ℒ
  M: '\u2133', // ℳ
  R: '\u211B', // ℛ
}

const SCRIPT_LOWER_EXCEPTIONS: Readonly<Record<string, string>> = {
  e: '\u212F', // ℯ
  g: '\u210A', // ℊ
  o: '\u2134', // ℴ
}

const DOUBLE_STRUCK_EXCEPTIONS: Readonly<Record<string, string>> = {
  C: '\u2102', // ℂ
  H: '\u210D', // ℍ
  N: '\u2115', // ℕ
  P: '\u2119', // ℙ
  Q: '\u211A', // ℚ
  R: '\u211D', // ℝ
  Z: '\u2124', // ℤ
}

const FRAKTUR_EXCEPTIONS: Readonly<Record<string, string>> = {
  C: '\u212D', // ℭ
  H: '\u210C', // ℌ
  I: '\u2111', // ℑ
  R: '\u211C', // ℜ
  Z: '\u2128', // ℨ
}

const SMALL_CAPS_MAP: Readonly<Record<string, string>> = {
  a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ғ', g: 'ɢ', h: 'ʜ', i: 'ɪ',
  j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ',
  s: 's', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ',
  A: 'ᴀ', B: 'ʙ', C: 'ᴄ', D: 'ᴅ', E: 'ᴇ', F: 'ғ', G: 'ɢ', H: 'ʜ', I: 'ɪ',
  J: 'ᴊ', K: 'ᴋ', L: 'ʟ', M: 'ᴍ', N: 'ɴ', O: 'ᴏ', P: 'ᴘ', Q: 'ǫ', R: 'ʀ',
  S: 's', T: 'ᴛ', U: 'ᴜ', V: 'ᴠ', W: 'ᴡ', X: 'x', Y: 'ʏ', Z: 'ᴢ',
}

const SUPERSCRIPT_MAP: Readonly<Record<string, string>> = {
  a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', f: 'ᶠ', g: 'ᵍ', h: 'ʰ', i: 'ⁱ',
  j: 'ʲ', k: 'ᵏ', l: 'ˡ', m: 'ᵐ', n: 'ⁿ', o: 'ᵒ', p: 'ᵖ', r: 'ʳ', s: 'ˢ',
  t: 'ᵗ', u: 'ᵘ', v: 'ᵛ', w: 'ʷ', x: 'ˣ', y: 'ʸ', z: 'ᶻ',
  A: 'ᴬ', B: 'ᴮ', D: 'ᴰ', E: 'ᴱ', G: 'ᴳ', H: 'ᴴ', I: 'ᴵ', J: 'ᴶ', K: 'ᴷ',
  L: 'ᴸ', M: 'ᴹ', N: 'ᴺ', O: 'ᴼ', P: 'ᴾ', R: 'ᴿ', T: 'ᵀ', U: 'ᵁ', V: 'ⱽ', W: 'ᵂ',
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
}

const SUBSCRIPT_MAP: Readonly<Record<string, string>> = {
  a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ',
  o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ',
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎',
}

const MIRROR_MAP: Readonly<Record<string, string>> = {
  a: 'ɒ', b: 'd', c: 'ɔ', d: 'b', e: 'ɘ', f: 'ʇ', g: 'ǫ', h: 'ʜ', i: 'i',
  j: 'ɾ', k: 'ʞ', l: 'l', m: 'm', n: 'n', o: 'o', p: 'q', q: 'p', r: 'ɿ',
  s: 'ƨ', t: 'ƚ', u: 'u', v: 'v', w: 'w', x: 'x', y: 'y', z: 'z',
  A: 'A', B: 'ᙠ', C: 'Ɔ', D: 'ᗡ', E: 'Ǝ', F: 'ꟻ', G: 'ວ', H: 'H', I: 'I',
  J: 'Ⴑ', K: 'ꓘ', L: '⅃', M: 'M', N: 'И', O: 'O', P: 'ꟼ', Q: 'Ọ', R: 'Я',
  S: 'Ƨ', T: 'T', U: 'U', V: 'V', W: 'W', X: 'X', Y: 'Y', Z: 'Z',
  '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<',
  '/': '\\', '\\': '/',
}

const CIRCLED_DIGIT_MAP: Readonly<Record<string, string>> = {
  '0': '⓪', '1': '①', '2': '②', '3': '③', '4': '④',
  '5': '⑤', '6': '⑥', '7': '⑦', '8': '⑧', '9': '⑨',
}

const NEGATIVE_CIRCLED_DIGIT_MAP: Readonly<Record<string, string>> = {
  '0': '⓿', '1': '❶', '2': '❷', '3': '❸', '4': '❹',
  '5': '❺', '6': '❻', '7': '❼', '8': '❽', '9': '❾',
}

const PARENTHESIZED_DIGIT_MAP: Readonly<Record<string, string>> = {
  '1': '⑴', '2': '⑵', '3': '⑶', '4': '⑷', '5': '⑸',
  '6': '⑹', '7': '⑺', '8': '⑻', '9': '⑼',
}

const TINY_TEXT_MAP: Readonly<Record<string, string>> = { ...SMALL_CAPS_MAP, ...SUPERSCRIPT_MAP }
const ARABIC_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/
const EMOJI_RE = /\p{Extended_Pictographic}/u

let cachedSegInput = ''
let cachedSegClusters: string[] = []

function segmentClusters(text: string): string[] {
  if (!text) return []
  if (text === cachedSegInput) return cachedSegClusters
  cachedSegInput = text
  cachedSegClusters = segmentGraphemes(text)
  return cachedSegClusters
}

/**
 * Maps ASCII characters within grapheme clusters using Unicode offsets + exception maps,
 * leaving combining clusters, emoji ZWJ sequences, and non-Latin scripts untouched.
 */
function mapAlphabet(
  text: string,
  upperBase: number,
  lowerBase: number,
  digitBase?: number,
  upperExceptions?: Readonly<Record<string, string>>,
  lowerExceptions?: Readonly<Record<string, string>>,
  digitExceptions?: Readonly<Record<string, string>>,
): FancyFontResult {
  if (!text) return { output: '', unsupportedChars: [] }
  const clusters = segmentClusters(text)
  let out = ''
  const unsupported = new Set<string>()

  for (const cluster of clusters) {
    if (cluster.length !== 1) {
      out += cluster
      continue
    }
    if (upperExceptions && cluster in upperExceptions) {
      out += upperExceptions[cluster]
      continue
    }
    if (lowerExceptions && cluster in lowerExceptions) {
      out += lowerExceptions[cluster]
      continue
    }
    if (digitExceptions && cluster in digitExceptions) {
      out += digitExceptions[cluster]
      continue
    }

    const code = cluster.codePointAt(0)
    if (code === undefined) continue

    if (code >= 65 && code <= 90) {
      out += String.fromCodePoint(upperBase + (code - 65))
    } else if (code >= 97 && code <= 122) {
      out += String.fromCodePoint(lowerBase + (code - 97))
    } else if (digitBase !== undefined && code >= 48 && code <= 57) {
      out += String.fromCodePoint(digitBase + (code - 48))
    } else {
      out += cluster
      if (/^[A-Za-z0-9]$/.test(cluster)) {
        unsupported.add(cluster)
      }
    }
  }

  return { output: out, unsupportedChars: Array.from(unsupported) }
}

/**
 * Grapheme-safe dictionary lookup mapper with optional per-line reversal.
 */
function mapDictionary(
  text: string,
  dict: Readonly<Record<string, string>>,
  reverseLines = false,
): FancyFontResult {
  if (!text) return { output: '', unsupportedChars: [] }
  const unsupported = new Set<string>()

  const mapLine = (line: string): string => {
    const clusters = segmentClusters(line)
    const seq = reverseLines ? [...clusters].reverse() : clusters
    let lineOut = ''
    for (const cluster of seq) {
      if (cluster.length === 1 && cluster in dict) {
        lineOut += dict[cluster]
      } else {
        lineOut += cluster
        if (/^[A-Za-z0-9]$/.test(cluster)) {
          unsupported.add(cluster)
        }
      }
    }
    return lineOut
  }

  const output = reverseLines ? text.replace(/\r\n/g, '\n').split('\n').map(mapLine).join('\n') : mapLine(text)
  return { output, unsupportedChars: Array.from(unsupported) }
}

/**
 * Appends a combining mark after each supported grapheme cluster safely,
 * skipping whitespace, pictographic emojis, and Arabic cursive letters so glyphs stay intact.
 */
function mapCombiningMark(text: string, combiningChar: string): FancyFontResult {
  if (!text) return { output: '', unsupportedChars: [] }
  const clusters = segmentClusters(text)
  let out = ''
  for (const cluster of clusters) {
    const shouldSkip = /^\s+$/.test(cluster) || EMOJI_RE.test(cluster) || ARABIC_CHAR_RE.test(cluster)
    out += shouldSkip ? cluster : `${cluster}${combiningChar}`
  }
  return { output: out, unsupportedChars: [] }
}

function decorate(
  text: string,
  prefix: string,
  suffix: string,
  baseTransform?: (t: string) => FancyFontResult,
): FancyFontResult {
  if (!text) return { output: '', unsupportedChars: [] }
  const base = baseTransform ? baseTransform(text) : { output: text, unsupportedChars: [] }
  return {
    output: `${prefix}${base.output}${suffix}`,
    unsupportedChars: base.unsupportedChars,
  }
}

// Reusable base transforms shared across studio & composer
const txBoldSerif = (t: string) => mapAlphabet(t, 0x1d400, 0x1d41a, 0x1d7ce)
const txBoldSans = (t: string) => mapAlphabet(t, 0x1d5d4, 0x1d5ee, 0x1d7ec)
const txItalicSerif = (t: string) => mapAlphabet(t, 0x1d434, 0x1d44e, undefined, undefined, { h: '\u210E' })
const txItalicSans = (t: string) => mapAlphabet(t, 0x1d608, 0x1d622)
const txBoldItalicSerif = (t: string) => mapAlphabet(t, 0x1d468, 0x1d482)
const txBoldItalicSans = (t: string) => mapAlphabet(t, 0x1d63c, 0x1d656)
const txSansSerif = (t: string) => mapAlphabet(t, 0x1d5a0, 0x1d5ba, 0x1d7e2)
const txScript = (t: string) =>
  mapAlphabet(t, 0x1d49c, 0x1d4b6, undefined, SCRIPT_UPPER_EXCEPTIONS, SCRIPT_LOWER_EXCEPTIONS)
const txBoldScript = (t: string) => mapAlphabet(t, 0x1d4d0, 0x1d4ea)
const txDoubleStruck = (t: string) =>
  mapAlphabet(t, 0x1d538, 0x1d552, 0x1d7d8, DOUBLE_STRUCK_EXCEPTIONS)
const txFraktur = (t: string) => mapAlphabet(t, 0x1d504, 0x1d51e, undefined, FRAKTUR_EXCEPTIONS)
const txBoldFraktur = (t: string) => mapAlphabet(t, 0x1d56c, 0x1d586)
const txMonospace = (t: string) => mapAlphabet(t, 0x1d670, 0x1d68a, 0x1d7f6)
const txFullwidth = (t: string) => mapAlphabet(t, 0xff21, 0xff41, 0xff10)
const txSmallCaps = (t: string) => mapDictionary(t, SMALL_CAPS_MAP)

/**
 * Curated symbol decorators used in both the catalog and Custom Studio Composer.
 */
export const DECORATOR_PRESETS: DecoratorPreset[] = [
  { id: 'none', name: 'None (Plain)', group: 'Lines', prefix: '', suffix: '' },
  { id: 'hearts-sweet', name: 'Classic Hearts', group: 'Hearts', prefix: '♥ ', suffix: ' ♥' },
  { id: 'hearts-sparkle', name: 'Sparkling Hearts', group: 'Hearts', prefix: '💖 ', suffix: ' 💖' },
  { id: 'stars-classic', name: 'Starlight', group: 'Stars', prefix: '★ ', suffix: ' ★' },
  { id: 'stars-sparkles', name: 'Sparkle Stars', group: 'Stars', prefix: '✨ ', suffix: ' ✨' },
  { id: 'arrows-double', name: 'Double Arrows', group: 'Arrows', prefix: '»——► ', suffix: ' ◄——«' },
  { id: 'arrows-clean', name: 'Sleek Arrows', group: 'Arrows', prefix: '➤ ', suffix: ' ◄' },
  { id: 'flowers-blossom', name: 'Lotus Petals', group: 'Flowers', prefix: '✿ ', suffix: ' ✿' },
  { id: 'flowers-cherry', name: 'Flora Wreath', group: 'Flowers', prefix: '❀ ', suffix: ' ❀' },
  { id: 'crowns-royal', name: 'Royal Crown', group: 'Crowns', prefix: '♛ ', suffix: ' ♛' },
  { id: 'crowns-king', name: 'Imperial Crown', group: 'Crowns', prefix: '👑 ', suffix: ' 👑' },
  { id: 'brackets-cjk', name: 'Corner Brackets', group: 'Brackets', prefix: '【 ', suffix: ' 】' },
  { id: 'brackets-double', name: 'Lenticular Double', group: 'Brackets', prefix: '『 ', suffix: ' 』' },
  { id: 'brackets-guillemets', name: 'Classic Guillemets', group: 'Brackets', prefix: '« ', suffix: ' »' },
  { id: 'lines-wings', name: 'Scroll Wings', group: 'Lines', prefix: '꧁ ', suffix: ' ꧂' },
  { id: 'lines-divider', name: 'Minimal Rule', group: 'Lines', prefix: '━━ ', suffix: ' ━━' },
  { id: 'borders-tibetan', name: 'Ornamental Frame', group: 'Borders', prefix: '༺ ', suffix: ' ༻' },
  { id: 'borders-diamond', name: 'Diamond Border', group: 'Borders', prefix: '❖ ', suffix: ' ❖' },
]

const DECORATOR_BY_ID = new Map(DECORATOR_PRESETS.map((d) => [d.id, d]))

function decorateFromPreset(
  presetId: string,
  text: string,
  baseTransform?: (t: string) => FancyFontResult,
): FancyFontResult {
  const deco = DECORATOR_BY_ID.get(presetId)
  return decorate(text, deco?.prefix || '', deco?.suffix || '', baseTransform)
}

/**
 * Comprehensive Unicode Typography & Decoration Registry.
 * Preserves legacy IDs for full backwards compatibility.
 */
export const FANCY_FONT_STYLES: FancyFontStyle[] = [
  // ================= CLASSIC =================
  {
    id: 'bold-serif',
    name: 'Bold (Serif)',
    category: 'Classic',
    keywords: ['serif', 'bold', 'strong', 'headline'],
    samplePreview: '𝐁𝐨𝐥𝐝 𝐒𝐞𝐫𝐢𝐟',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: txBoldSerif,
  },
  {
    id: 'bold-sans',
    name: 'Bold (Sans Serif)',
    category: 'Classic',
    keywords: ['sans', 'bold', 'clean', 'modern'],
    samplePreview: '𝗕𝗼𝗹𝗱 𝗦𝗮𝗻𝘀',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: txBoldSans,
  },
  {
    id: 'italic-serif',
    name: 'Italic (Serif)',
    category: 'Classic',
    keywords: ['italic', 'serif', 'slanted'],
    samplePreview: '𝐼𝑡𝑎𝑙𝑖𝑐 𝑆𝑒𝑟𝑖𝑓',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: txItalicSerif,
  },
  {
    id: 'italic-sans',
    name: 'Italic (Sans Serif)',
    category: 'Classic',
    keywords: ['italic', 'sans', 'oblique'],
    samplePreview: '𝘐𝘵𝘢𝘭𝘪𝘤 𝘚𝘢𝘯𝘴',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: txItalicSans,
  },
  {
    id: 'bold-italic-serif',
    name: 'Bold Italic (Serif)',
    category: 'Classic',
    keywords: ['bold', 'italic', 'serif', 'emphasis'],
    samplePreview: '𝑩𝒐𝒍𝒅 𝑰𝒕𝒂𝒍𝒊𝒄',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: txBoldItalicSerif,
  },
  {
    id: 'bold-italic-sans',
    name: 'Bold Italic (Sans)',
    category: 'Classic',
    keywords: ['bold', 'italic', 'sans'],
    samplePreview: '𝘽𝙤𝙡𝙙 𝙄𝙩𝙖𝙡𝙞𝙘',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: txBoldItalicSans,
  },
  {
    id: 'sans-serif',
    name: 'Sans Serif (Unicode)',
    category: 'Classic',
    keywords: ['sans serif', 'clean', 'mathematical sans'],
    samplePreview: '𝖲𝖺𝗇𝗌 𝖲𝖾𝗋𝗂𝖿',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: txSansSerif,
  },
  {
    id: 'serif-spaced',
    name: 'Serif Editorial',
    category: 'Classic',
    keywords: ['serif', 'editorial', 'spaced'],
    samplePreview: '𝐄𝐝𝐢𝐭𝐨𝐫𝐢𝐚𝐥',
    scriptSupport: 'latin-only',
    compatibilityNote: 'Unicode Bold Serif display glyph mapping; preserves non-Latin scripts.',
    hasScreenReaderWarning: true,
    transform: (t) => decorate(t, '“', '”', txBoldSerif),
  },
  {
    id: 'monospace',
    name: 'Monospace',
    category: 'Classic',
    keywords: ['monospace', 'code', 'typewriter', 'fixed'],
    samplePreview: '𝙼𝚘𝚗𝚘𝚜𝚙𝚊𝚌𝚎',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: txMonospace,
  },
  {
    id: 'small-caps',
    name: 'Small Caps',
    category: 'Classic',
    keywords: ['small caps', 'minimal', 'uppercase'],
    samplePreview: 'sᴍᴀʟʟ ᴄᴀᴘs',
    scriptSupport: 'latin-only',
    compatibilityNote: 'Letters without true small-caps glyphs (like s, x) remain standard lowercase.',
    transform: txSmallCaps,
  },
  {
    id: 'script-cursive',
    name: 'Script (Cursive)',
    category: 'Classic',
    keywords: ['script', 'cursive', 'calligraphy', 'handwriting'],
    samplePreview: '𝒮𝒸𝓇𝒾𝓅𝓉',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: txScript,
  },
  {
    id: 'bold-script',
    name: 'Bold Script',
    category: 'Classic',
    keywords: ['bold script', 'cursive', 'signature'],
    samplePreview: '𝓑𝓸𝓵𝓭 𝓢𝓬𝓻𝓲𝓹𝓽',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: txBoldScript,
  },
  {
    id: 'fraktur-gothic',
    name: 'Fraktur',
    category: 'Classic',
    keywords: ['fraktur', 'gothic', 'blackletter'],
    samplePreview: '𝔉𝔯𝔞𝔨𝔱𝔲𝔯',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: txFraktur,
  },
  {
    id: 'double-struck',
    name: 'Double-Struck',
    category: 'Classic',
    keywords: ['double struck', 'blackboard', 'math', 'outline'],
    samplePreview: '𝔻𝕠𝕦𝕓𝕝𝕖-𝕊𝕥𝕣𝕦𝕔𝕜',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: txDoubleStruck,
  },

  // ================= DECORATIVE =================
  {
    id: 'bold-fraktur',
    name: 'Gothic (Bold Fraktur)',
    category: 'Decorative',
    keywords: ['gothic', 'blackletter', 'old english', 'bold fraktur'],
    samplePreview: '𝕲𝖔𝖙𝖍𝖎𝖈',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: txBoldFraktur,
  },
  {
    id: 'blackletter-crest',
    name: 'Blackletter Crest',
    category: 'Decorative',
    keywords: ['blackletter', 'medieval', 'gothic'],
    samplePreview: '⚜ 𝔅𝔩𝔞𝔠𝔨𝔩𝔢𝔱𝔱𝔢𝔯 ⚜',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: (t) => decorate(t, '⚜ ', ' ⚜', txFraktur),
  },
  {
    id: 'old-english',
    name: 'Old English',
    category: 'Decorative',
    keywords: ['old english', 'medieval', 'gothic'],
    samplePreview: '✠ 𝕺𝖑𝖉 𝕰𝖓𝖌𝖑𝖎𝖘𝖍 ✠',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: (t) => decorate(t, '✠ ', ' ✠', txBoldFraktur),
  },
  {
    id: 'circled-bubble',
    name: 'Bubble / Circled',
    category: 'Decorative',
    keywords: ['bubble', 'circled', 'round'],
    samplePreview: 'Ⓑⓤⓑⓑⓛⓔ ①②',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: (t) => mapAlphabet(t, 0x24b6, 0x24d0, undefined, undefined, undefined, CIRCLED_DIGIT_MAP),
  },
  {
    id: 'negative-circled',
    name: 'Negative Circled',
    category: 'Decorative',
    keywords: ['negative circled', 'dark bubble', 'filled circle'],
    samplePreview: '🅝🅔🅖🅐🅣🅘🅥🅔',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: (t) =>
      mapAlphabet(t, 0x1f150, 0x1f150, undefined, undefined, undefined, NEGATIVE_CIRCLED_DIGIT_MAP),
  },
  {
    id: 'squared',
    name: 'Square (Boxed)',
    category: 'Decorative',
    keywords: ['square', 'squared', 'box', 'block'],
    samplePreview: '🅂🅀🅄🄰🅁🄴',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: (t) => mapAlphabet(t, 0x1f130, 0x1f130),
  },
  {
    id: 'negative-squared',
    name: 'Negative Square',
    category: 'Decorative',
    keywords: ['negative square', 'filled box', 'keycap'],
    samplePreview: '🆂🆀🆄🅰🆁🅴',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: (t) => mapAlphabet(t, 0x1f170, 0x1f170),
  },
  {
    id: 'parenthesized',
    name: 'Parenthesized',
    category: 'Decorative',
    keywords: ['parenthesized', 'brackets', 'enclosed'],
    samplePreview: '⒫⒜⒭⒠⒩ ⑴⑵',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: (t) =>
      mapAlphabet(t, 0x249c, 0x249c, undefined, undefined, undefined, PARENTHESIZED_DIGIT_MAP),
  },
  {
    id: 'fullwidth',
    name: 'Fullwidth',
    category: 'Decorative',
    keywords: ['fullwidth', 'vaporwave', 'wide', 'aesthetic'],
    samplePreview: 'Ｆｕｌｌｗｉｄｔｈ',
    scriptSupport: 'latin-only',
    transform: txFullwidth,
  },
  {
    id: 'upside-down',
    name: 'Upside Down',
    category: 'Decorative',
    keywords: ['upside down', 'flipped', 'inverted'],
    samplePreview: 'uʍop ǝpᴉsd∩',
    scriptSupport: 'latin-only',
    compatibilityNote: 'Flips supported Latin letters, numbers & punctuation per line; preserves emojis & Indic scripts.',
    transform: (t) => {
      const res = invertText(t, 'upside-down')
      return { output: res.output, unsupportedChars: res.unsupportedChars }
    },
  },
  {
    id: 'mirror-text',
    name: 'Mirror Text',
    category: 'Decorative',
    keywords: ['mirror', 'reversed', 'backwards', 'reflected'],
    samplePreview: 'ƚxɘT ɿoɿɿiM',
    scriptSupport: 'latin-only',
    compatibilityNote: 'Horizontally mirrors supported Latin letters per line while keeping grapheme clusters intact.',
    transform: (t) => mapDictionary(t, MIRROR_MAP, true),
  },

  // ================= TEXT EFFECTS =================
  {
    id: 'underline',
    name: 'Underline',
    category: 'Text Effects',
    keywords: ['underline', 'line', 'combining'],
    samplePreview: 'U̲n̲d̲e̲r̲l̲i̲n̲e̲',
    scriptSupport: 'universal',
    compatibilityNote: 'Adds U+0332 combining underline per cluster while keeping pictographic emoji and cursive Arabic clean.',
    transform: (t) => mapCombiningMark(t, '\u0332'),
  },
  {
    id: 'double-underline',
    name: 'Double Underline',
    category: 'Text Effects',
    keywords: ['double underline', 'emphasis'],
    samplePreview: 'D̳o̳u̳b̳l̳e̳',
    scriptSupport: 'universal',
    transform: (t) => mapCombiningMark(t, '\u0333'),
  },
  {
    id: 'strikethrough',
    name: 'Strikethrough',
    category: 'Text Effects',
    keywords: ['strikethrough', 'strike', 'cross out'],
    samplePreview: 'S̶t̶r̶i̶k̶e̶',
    scriptSupport: 'universal',
    transform: (t) => mapCombiningMark(t, '\u0336'),
  },
  {
    id: 'slash-through',
    name: 'Slash Text',
    category: 'Text Effects',
    keywords: ['slash', 'diagonal', 'redact'],
    samplePreview: 'S̷l̷a̷s̷h̷',
    scriptSupport: 'universal',
    transform: (t) => mapCombiningMark(t, '\u0337'),
  },
  {
    id: 'overline',
    name: 'Overline',
    category: 'Text Effects',
    keywords: ['overline', 'top line'],
    samplePreview: 'O̅v̅e̅r̅l̅i̅n̅e̅',
    scriptSupport: 'universal',
    transform: (t) => mapCombiningMark(t, '\u0305'),
  },
  {
    id: 'dotted-text',
    name: 'Dotted Text',
    category: 'Text Effects',
    keywords: ['dotted', 'dots', 'combining'],
    samplePreview: 'Ḍọṭṭẹḍ',
    scriptSupport: 'universal',
    transform: (t) => mapCombiningMark(t, '\u0323'),
  },
  {
    id: 'wavy-strike',
    name: 'Wavy Strikethrough',
    category: 'Text Effects',
    keywords: ['wavy', 'tilde', 'strike'],
    samplePreview: 'W̴a̴v̴y̴',
    scriptSupport: 'universal',
    transform: (t) => mapCombiningMark(t, '\u0334'),
  },
  {
    id: 'superscript',
    name: 'Superscript',
    category: 'Text Effects',
    keywords: ['superscript', 'tiny', 'above', 'exponent'],
    samplePreview: 'ˢᵘᵖᵉʳˢᶜʳⁱᵖᵗ',
    scriptSupport: 'latin-only',
    compatibilityNote: 'Unicode superscript lacks q/Q and some capitals (preserved cleanly when absent).',
    transform: (t) => mapDictionary(t, SUPERSCRIPT_MAP),
  },
  {
    id: 'subscript',
    name: 'Subscript',
    category: 'Text Effects',
    keywords: ['subscript', 'tiny below', 'chemical'],
    samplePreview: 'ₛᵤbₛcᵣᵢₚₜ',
    scriptSupport: 'latin-only',
    compatibilityNote: 'Unicode subscript covers 18 letters & digits 0–9; unsupported letters remain normal.',
    transform: (t) => mapDictionary(t, SUBSCRIPT_MAP),
  },
  {
    id: 'tiny-text',
    name: 'Tiny Text',
    category: 'Text Effects',
    keywords: ['tiny', 'mini', 'micro', 'small'],
    samplePreview: 'ᵗⁱⁿʸ ᵗᵉˣᵗ',
    scriptSupport: 'latin-only',
    compatibilityNote: 'Maps lowercase letters/digits to tiny superscript glyphs and fallback to small caps.',
    transform: (t) => mapDictionary(t, TINY_TEXT_MAP),
  },
  {
    id: 'zalgo-glitch',
    name: 'Zalgo / Glitch',
    category: 'Text Effects',
    keywords: ['zalgo', 'glitch', 'cursed', 'creepy', 'cyberpunk'],
    samplePreview: 'Z̷̤a̶l̷̩g̸o̵̩',
    scriptSupport: 'universal',
    compatibilityNote: 'Bounded combining stacks applied safely to ASCII letters/digits so Indic & emoji stay intact.',
    hasScreenReaderWarning: true,
    transform: (t) => ({ output: toGlitchUnicode(t), unsupportedChars: [] }),
  },
  {
    id: 'spaced-aesthetic',
    name: 'Spaced Aesthetic',
    category: 'Text Effects',
    keywords: ['spaced', 'wide', 'tracking', 'vaporwave'],
    samplePreview: 'S P A C E D',
    scriptSupport: 'universal',
    transform: (t) => ({ output: segmentClusters(t).join(' '), unsupportedChars: [] }),
  },

  // ================= SOCIAL MEDIA =================
  {
    id: 'instagram-bio',
    name: 'Instagram Bio',
    category: 'Social Media',
    keywords: ['instagram', 'bio', 'creator', 'ig', 'aesthetic'],
    samplePreview: '✦ 𝑩𝒊𝒐 𝑺𝒕𝒚𝒍𝒆 ✦',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: (t) => decorate(t, '✦ ', ' ✦', txBoldItalicSerif),
  },
  {
    id: 'facebook-names',
    name: 'Facebook Names',
    category: 'Social Media',
    keywords: ['facebook', 'fb', 'profile', 'name'],
    samplePreview: '꧁ 𝔽𝕒𝕔𝕖𝕓𝕠𝕠𝕜 ꧂',
    scriptSupport: 'latin-only',
    compatibilityNote: 'Use for bios/captions; Facebook enforces real-name policies on core account names.',
    hasScreenReaderWarning: true,
    transform: (t) => decorate(t, '꧁ ', ' ꧂', txDoubleStruck),
  },
  {
    id: 'tiktok-usernames',
    name: 'TikTok Usernames',
    category: 'Social Media',
    keywords: ['tiktok', 'profile', 'nickname', 'caption'],
    samplePreview: '⚡ 𝐓𝐢𝐤𝐓𝐨𝐤 ⚡',
    scriptSupport: 'latin-only',
    compatibilityNote: 'Ideal for TikTok display names & bios (max 30/80 chars); login @handles require ASCII.',
    hasScreenReaderWarning: true,
    transform: (t) => decorate(t, '⚡ ', ' ⚡', txBoldSans),
  },
  {
    id: 'whatsapp-stylish',
    name: 'WhatsApp Stylish Text',
    category: 'Social Media',
    keywords: ['whatsapp', 'status', 'chat', 'message'],
    samplePreview: '✿ 𝒲𝒽𝒶𝓉𝓈𝒜𝓅𝓅 ✿',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: (t) => decorate(t, '✿ ', ' ✿', txScript),
  },
  {
    id: 'discord-profiles',
    name: 'Discord Profiles',
    category: 'Social Media',
    keywords: ['discord', 'server', 'channel', 'role', 'bio'],
    samplePreview: '『 𝘿𝙞𝙨𝙘𝙤𝙧𝙙 』',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: (t) => decorate(t, '『 ', ' 』', txBoldItalicSans),
  },
  {
    id: 'gaming-names',
    name: 'Gaming Names',
    category: 'Social Media',
    keywords: ['gaming', 'gamer', 'bgmi', 'freefire', 'valorant'],
    samplePreview: '乡 𝕲𝖆𝖒𝖊𝖗 乡',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: (t) => decorate(t, '乡 ', ' 乡', txBoldFraktur),
  },
  {
    id: 'clan-tags',
    name: 'Clan Tags',
    category: 'Social Media',
    keywords: ['clan', 'squad', 'guild', 'esports'],
    samplePreview: '【 𝗖𝗟𝗔𝗡 】',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: (t) => decorate(t, '【 ', ' 】', txBoldSans),
  },
  {
    id: 'decorative-nicknames',
    name: 'Decorative Nicknames',
    category: 'Social Media',
    keywords: ['nickname', 'display name', 'stylish'],
    samplePreview: '★彡 𝓷𝓲𝓬𝓴𝓷𝓪𝓶𝓮 彡★',
    scriptSupport: 'latin-only',
    hasScreenReaderWarning: true,
    transform: (t) => decorate(t, '★彡 ', ' 彡★', txBoldScript),
  },

  // ================= SYMBOL DECORATION =================
  {
    id: 'heart-surround',
    name: 'Hearts Surround',
    category: 'Symbol Decoration',
    keywords: ['hearts', 'love', 'cute'],
    samplePreview: '♥ 𝑸𝑼𝑩𝑵𝑬𝑿𝑨 ♥',
    scriptSupport: 'latin-only',
    transform: (t) => decorateFromPreset('hearts-sweet', t, txBoldItalicSerif),
  },
  {
    id: 'sparkle-stars',
    name: 'Stars & Sparkles',
    category: 'Symbol Decoration',
    keywords: ['stars', 'sparkles', 'shine'],
    samplePreview: '✨ 𝓢𝓽𝓪𝓻𝓼 ✨',
    scriptSupport: 'latin-only',
    transform: (t) => decorateFromPreset('stars-sparkles', t, txBoldScript),
  },
  {
    id: 'arrow-wrap',
    name: 'Arrows Divider',
    category: 'Symbol Decoration',
    keywords: ['arrows', 'pointer', 'direction'],
    samplePreview: '➤ 𝗔𝗿𝗿𝗼𝘄𝘀 ◄',
    scriptSupport: 'latin-only',
    transform: (t) => decorateFromPreset('arrows-clean', t, txBoldSans),
  },
  {
    id: 'floral-prefix',
    name: 'Flowers Accent',
    category: 'Symbol Decoration',
    keywords: ['flowers', 'petal', 'floral', 'aesthetic'],
    samplePreview: '❀ 𝔽𝕝𝕠𝕨𝕖𝕣𝕤 ❀',
    scriptSupport: 'latin-only',
    transform: (t) => decorateFromPreset('flowers-cherry', t, txDoubleStruck),
  },
  {
    id: 'royal-crown',
    name: 'Crowns Accent',
    category: 'Symbol Decoration',
    keywords: ['crowns', 'king', 'queen', 'royal'],
    samplePreview: '♛ 𝑪𝒓𝒐𝒘𝒏 ♛',
    scriptSupport: 'latin-only',
    transform: (t) => decorateFromPreset('crowns-royal', t, txBoldItalicSerif),
  },
  {
    id: 'asian-brackets',
    name: 'Corner Brackets',
    category: 'Symbol Decoration',
    keywords: ['brackets', 'corner', 'frame'],
    samplePreview: '【 𝔹𝕣𝕒𝕔𝕜𝕖𝕥𝕤 】',
    scriptSupport: 'latin-only',
    transform: (t) => decorateFromPreset('brackets-cjk', t, txDoubleStruck),
  },
  {
    id: 'line-banner',
    name: 'Geometric Lines',
    category: 'Symbol Decoration',
    keywords: ['lines', 'rule', 'divider', 'minimal'],
    samplePreview: '━━ 𝙼𝚒𝚗𝚒𝚖𝚊𝚕 ━━',
    scriptSupport: 'latin-only',
    transform: (t) => decorateFromPreset('lines-divider', t, txMonospace),
  },
  {
    id: 'wings-brackets',
    name: 'Scroll Borders',
    category: 'Symbol Decoration',
    keywords: ['borders', 'wings', 'ornate', 'prefixes', 'suffixes'],
    samplePreview: '꧁ 𝒲𝒾𝓃ℊ𝓈 ꧂',
    scriptSupport: 'latin-only',
    transform: (t) => decorateFromPreset('lines-wings', t, txScript),
  },

  // ================= INTERNATIONAL (MULTILINGUAL SAFE) =================
  {
    id: 'intl-royal-scroll',
    name: 'Universal Ornamental Scroll',
    category: 'International',
    keywords: ['bengali', 'arabic', 'devanagari', 'cjk', 'cyrillic', 'greek', 'hebrew', 'thai', 'international', 'multilingual'],
    samplePreview: '꧁ বাংলা • العربية • 日本語 ꧂',
    scriptSupport: 'universal',
    compatibilityNote: '100% lossless across Bengali, Arabic, Devanagari, CJK, Cyrillic, Greek, Hebrew, Thai & Emoji.',
    transform: (t) => decorateFromPreset('lines-wings', t),
  },
  {
    id: 'intl-corner-brackets',
    name: 'Universal CJK Corner Brackets',
    category: 'International',
    keywords: ['japanese', 'korean', 'chinese', 'cjk', 'multilingual', 'bengali'],
    samplePreview: '【 日本語 • 한국어 • 中文 】',
    scriptSupport: 'universal',
    compatibilityNote: 'Preserves native CJK, Hangul, Indic, and RTL glyphs untouched.',
    transform: (t) => decorateFromPreset('brackets-cjk', t),
  },
  {
    id: 'intl-rtl-guillemets',
    name: 'Universal Classic Guillemets',
    category: 'International',
    keywords: ['arabic', 'hebrew', 'cyrillic', 'greek', 'french', 'rtl', 'multilingual'],
    samplePreview: '« العربية • עברית • Русский »',
    scriptSupport: 'universal',
    compatibilityNote: 'Ideal for RTL Arabic & Hebrew as well as Cyrillic & Greek without breaking cursiveness.',
    transform: (t) => decorateFromPreset('brackets-guillemets', t),
  },
  {
    id: 'intl-starlight-frame',
    name: 'Universal Starlight Stamp',
    category: 'International',
    keywords: ['bengali', 'devanagari', 'thai', 'multilingual', 'stars'],
    samplePreview: '★ বাংলা • हिन्दी • ไทย ★',
    scriptSupport: 'universal',
    transform: (t) => decorateFromPreset('stars-classic', t),
  },
  {
    id: 'intl-floral-frame',
    name: 'Universal Lotus Wreath',
    category: 'International',
    keywords: ['bengali', 'hindi', 'thai', 'tamil', 'multilingual', 'flowers'],
    samplePreview: '✿ নমস্কার • नमस्ते ✿',
    scriptSupport: 'universal',
    transform: (t) => decorateFromPreset('flowers-blossom', t),
  },
  {
    id: 'intl-diamond-border',
    name: 'Universal Diamond Border',
    category: 'International',
    keywords: ['greek', 'cyrillic', 'korean', 'arabic', 'bengali', 'multilingual'],
    samplePreview: '❖ Ελληνικά • 한국어 ❖',
    scriptSupport: 'universal',
    transform: (t) => decorateFromPreset('borders-diamond', t),
  },
]

export const STYLE_CATEGORIES: Array<'All' | FancyFontCategory> = [
  'All',
  'Classic',
  'Decorative',
  'Text Effects',
  'Social Media',
  'Symbol Decoration',
  'International',
]

export const SAMPLE_PRESETS: Array<{ id: string; label: string; text: string }> = [
  { id: 'english', label: 'English Creative', text: 'QUBNEXA Creative Studio ✨ 2026' },
  { id: 'bengali', label: 'Bengali (বাংলা)', text: 'বাংলা সৃজনশীল স্টুডিও ✨ ২০২৬' },
  { id: 'arabic', label: 'Arabic (العربية)', text: 'أهلاً بكم في استوديو الإبداع ✨' },
  { id: 'mixed', label: 'Mixed Multilingual', text: 'Hello বাংলা العربية 日本語 한국어 🚀' },
]

/**
 * Composes any base style transformation with optional symbol decorator & custom prefix/suffix.
 */
export function applyCustomStudioStyle(
  text: string,
  options: {
    baseStyleId?: string
    decoratorId?: string
    customPrefix?: string
    customSuffix?: string
  },
): FancyFontResult {
  if (!text) return { output: '', unsupportedChars: [] }

  const style = options.baseStyleId
    ? FANCY_FONT_STYLES.find((s) => s.id === options.baseStyleId)
    : undefined
  const baseRes = style ? style.transform(text) : { output: text, unsupportedChars: [] }

  const deco = options.decoratorId ? DECORATOR_BY_ID.get(options.decoratorId) : undefined
  const prefix = `${deco?.prefix || ''}${options.customPrefix || ''}`
  const suffix = `${options.customSuffix || ''}${deco?.suffix || ''}`

  return {
    output: `${prefix}${baseRes.output}${suffix}`,
    unsupportedChars: baseRes.unsupportedChars,
  }
}

/**
 * Inspects Unicode scripts present in input text so the UI can highlight
 * compatible international transforms without silently mangling non-Latin scripts.
 */
export function inspectInputScripts(text: string): ScriptInspection {
  if (!text) {
    return {
      scripts: [],
      hasLatin: false,
      hasNonLatin: false,
      hasRtl: false,
    }
  }

  const detected: string[] = []
  const tests: Array<[string, RegExp]> = [
    ['Latin', /[A-Za-z]/],
    ['Bengali', /[\u0980-\u09FF]/],
    ['Arabic', ARABIC_CHAR_RE],
    ['Devanagari', /[\u0900-\u097F]/],
    ['Cyrillic', /[\u0400-\u04FF]/],
    ['Greek', /[\u0370-\u03FF]/],
    ['Hebrew', /[\u0590-\u05FF]/],
    ['Korean', /[\uAC00-\uD7AF\u1100-\u11FF]/],
    ['Thai', /[\u0E00-\u0E7F]/],
  ]

  for (const [label, regex] of tests) {
    if (regex.test(text)) detected.push(label)
  }

  const hasKana = /[\u3040-\u309F\u30A0-\u30FF]/.test(text)
  if (hasKana) {
    detected.push('Japanese')
  } else if (/[\u4E00-\u9FFF]/.test(text)) {
    detected.push('CJK (Chinese / Kanji)')
  }

  if (EMOJI_RE.test(text)) detected.push('Emoji')

  const hasLatin = /[A-Za-z]/.test(text)
  const hasRtl = /[\u0600-\u06FF\u0590-\u05FF]/.test(text)
  const hasNonLatin = detected.some((s) => s !== 'Latin' && s !== 'Emoji')

  return {
    scripts: detected,
    hasLatin,
    hasNonLatin,
    hasRtl,
  }
}

const PLATFORM_LIMITS_SPEC: Array<{
  id: string
  platform: string
  limit: number
  countMode: 'utf16' | 'graphemes'
}> = [
  { id: 'instagram-bio', platform: 'Instagram Bio', limit: 150, countMode: 'utf16' },
  { id: 'tiktok-bio', platform: 'TikTok Bio', limit: 80, countMode: 'utf16' },
  { id: 'discord-name', platform: 'Discord Display', limit: 32, countMode: 'graphemes' },
  { id: 'whatsapp-about', platform: 'WhatsApp About', limit: 139, countMode: 'utf16' },
  { id: 'x-post', platform: 'X / Twitter Post', limit: 280, countMode: 'utf16' },
]

/**
 * Evaluates text length against common social platform limits.
 */
export function checkPlatformLimits(text: string): PlatformLimitCheck[] {
  const utf16Len = text.length
  const graphemeLen = segmentClusters(text).length

  return PLATFORM_LIMITS_SPEC.map((spec) => {
    const used = spec.countMode === 'graphemes' ? graphemeLen : utf16Len
    const remaining = spec.limit - used
    const percent = Math.min(100, Math.round((used / spec.limit) * 100))
    const status: PlatformLimitCheck['status'] =
      used > spec.limit ? 'over' : used >= spec.limit * 0.85 ? 'near' : 'ok'
    return {
      ...spec,
      used,
      remaining,
      percent,
      status,
    }
  })
}
