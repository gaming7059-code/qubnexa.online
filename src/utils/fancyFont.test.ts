import test from 'node:test'
import assert from 'node:assert/strict'
import {
  FANCY_FONT_STYLES,
  STYLE_CATEGORIES,
  applyCustomStudioStyle,
  checkPlatformLimits,
  inspectInputScripts,
  segmentGraphemes,
} from './fancyFont.ts'

test('FANCY_FONT_STYLES contains at least 30 distinct Unicode styles across all 6 studio categories', () => {
  assert.ok(FANCY_FONT_STYLES.length >= 45, `Expected >= 45 styles, found ${FANCY_FONT_STYLES.length}`)
  const uniqueIds = new Set(FANCY_FONT_STYLES.map((s) => s.id))
  assert.strictEqual(uniqueIds.size, FANCY_FONT_STYLES.length, 'All style IDs must be unique')

  for (const cat of STYLE_CATEGORIES) {
    if (cat === 'All') continue
    assert.ok(
      FANCY_FONT_STYLES.some((s) => s.category === cat),
      `Expected at least one style in category ${cat}`,
    )
  }
})

test('Bold Serif and Bold Sans transform letters and digits', () => {
  const boldSerif = FANCY_FONT_STYLES.find((s) => s.id === 'bold-serif')
  assert.ok(boldSerif)
  assert.strictEqual(boldSerif.transform('Hello 123').output, '𝐇𝐞𝐥𝐥𝐨 𝟏𝟐𝟑')

  const boldSans = FANCY_FONT_STYLES.find((s) => s.id === 'bold-sans')
  assert.ok(boldSans)
  assert.strictEqual(boldSans.transform('Hello 123').output, '𝗛𝗲𝗹𝗹𝗼 𝟭𝟮𝟯')
})

test('Mathematical exceptions are preserved in Script, Fraktur, and Double Struck', () => {
  const script = FANCY_FONT_STYLES.find((s) => s.id === 'script-cursive')
  assert.ok(script)
  const scriptRes = script.transform('BEFH e')
  assert.ok(scriptRes.output.includes('ℬ'))
  assert.ok(scriptRes.output.includes('ℰ'))
  assert.ok(scriptRes.output.includes('ℯ'))

  const doubleStruck = FANCY_FONT_STYLES.find((s) => s.id === 'double-struck')
  assert.ok(doubleStruck)
  const dsRes = doubleStruck.transform('CHN Z')
  assert.ok(dsRes.output.includes('ℂ'))
  assert.ok(dsRes.output.includes('ℕ'))
  assert.ok(dsRes.output.includes('ℤ'))
})

test('Circled, Negative Circled, Parenthesized, Squared and Fullwidth handle digits accurately', () => {
  const circled = FANCY_FONT_STYLES.find((s) => s.id === 'circled-bubble')
  assert.ok(circled)
  assert.strictEqual(circled.transform('ABC 019').output, 'ⒶⒷⒸ ⓪①⑨')

  const negCircled = FANCY_FONT_STYLES.find((s) => s.id === 'negative-circled')
  assert.ok(negCircled)
  assert.strictEqual(negCircled.transform('019').output, '⓿❶❾')

  const parenthesized = FANCY_FONT_STYLES.find((s) => s.id === 'parenthesized')
  assert.ok(parenthesized)
  assert.strictEqual(parenthesized.transform('ab 19').output, '⒜⒝ ⑴⑼')

  const fullwidth = FANCY_FONT_STYLES.find((s) => s.id === 'fullwidth')
  assert.ok(fullwidth)
  assert.strictEqual(fullwidth.transform('Hi 9').output, 'Ｈｉ ９')
})

test('Small Caps, Superscript, Sans Serif, and Mirror transform accurately', () => {
  const smallCaps = FANCY_FONT_STYLES.find((s) => s.id === 'small-caps')
  assert.ok(smallCaps)
  assert.strictEqual(smallCaps.transform('hello').output, 'ʜᴇʟʟᴏ')

  const superscript = FANCY_FONT_STYLES.find((s) => s.id === 'superscript')
  assert.ok(superscript)
  assert.strictEqual(superscript.transform('abc 12').output, 'ᵃᵇᶜ ¹²')

  const sansSerif = FANCY_FONT_STYLES.find((s) => s.id === 'sans-serif')
  assert.ok(sansSerif)
  assert.strictEqual(sansSerif.transform('Ab0').output, '𝖠𝖻𝟢')

  const mirror = FANCY_FONT_STYLES.find((s) => s.id === 'mirror-text')
  assert.ok(mirror)
  assert.strictEqual(mirror.transform('Ab\ncd').output, 'dA\nbɔ')
})

test('Combining diacritic styles preserve grapheme clusters, combining marks, and whitespace', () => {
  const strike = FANCY_FONT_STYLES.find((s) => s.id === 'strikethrough')
  assert.ok(strike)
  assert.strictEqual(strike.transform('a b').output, 'a\u0336 b\u0336')

  const underline = FANCY_FONT_STYLES.find((s) => s.id === 'underline')
  assert.ok(underline)
  assert.strictEqual(underline.transform('c d').output, 'c\u0332 d\u0332')

  // Combining accent on 'e\u0301' stays one intact cluster instead of inserting \u0332 between base and acute
  const accented = underline.transform('Cafe\u0301')
  assert.strictEqual(accented.output, 'C\u0332a\u0332f\u0332e\u0301\u0332')

  // Arabic cursive letters and ZWJ emojis remain clean without combining-mark corruption
  const mixed = underline.transform('Hi العربية 👨‍👩‍👧‍👦')
  assert.strictEqual(mixed.output, 'H\u0332i\u0332 العربية 👨‍👩‍👧‍👦')
})

test('Preserves emoji ZWJ sequences and multi-byte surrogate pairs across every style', () => {
  const testInput = 'Hello 👨‍👩‍👧‍👦 🚀 🌟'
  for (const style of FANCY_FONT_STYLES) {
    const res = style.transform(testInput)
    assert.ok(res.output.includes('👨‍👩‍👧‍👦'), `Style ${style.id} split ZWJ family emoji`)
    assert.ok(res.output.includes('🚀'), `Style ${style.id} corrupted rocket emoji`)
    assert.ok(res.output.includes('🌟'), `Style ${style.id} corrupted star emoji`)
  }
})

test('Preserves Bengali, Arabic, Devanagari, CJK, Cyrillic, Greek, Hebrew, and Thai intact without Latin substitution corruption', () => {
  const samples = [
    'বাংলা ভাষা',
    'العربية الجميلة',
    'हिन्दी पाठ',
    'Привет мир',
    'Ελλάδα',
    'שלום',
    '日本語テスト',
    '한국어',
    '中文测试',
    'สวัสดี',
  ]

  for (const sample of samples) {
    const inspection = inspectInputScripts(sample)
    assert.strictEqual(inspection.hasNonLatin, true)

    // Latin-only style must preserve every non-Latin character cleanly
    const boldSerif = FANCY_FONT_STYLES.find((s) => s.id === 'bold-serif')!
    assert.strictEqual(boldSerif.transform(sample).output, sample)

  // International decorator styles preserve native text identically between prefix & suffix
  const intlScroll = FANCY_FONT_STYLES.find((s) => s.id === 'intl-royal-scroll')!
  assert.strictEqual(intlScroll.transform(sample).output, `꧁ ${sample} ꧂`)
  }
})

test('inspectInputScripts disambiguates Japanese kana context from ambiguous CJK Han characters', () => {
  const jp = inspectInputScripts('日本語テスト')
  assert.ok(jp.scripts.includes('Japanese'))
  assert.ok(!jp.scripts.includes('CJK (Chinese / Kanji)'))

  const cn = inspectInputScripts('中文测试')
  assert.ok(cn.scripts.includes('CJK (Chinese / Kanji)'))
  assert.ok(!cn.scripts.includes('Japanese'))
})

test('applyCustomStudioStyle composes base style, symbol decorator, and custom prefix/suffix cleanly', () => {
  const composed = applyCustomStudioStyle('Studio', {
    baseStyleId: 'bold-sans',
    decoratorId: 'stars-sparkles',
    customPrefix: '[',
    customSuffix: ']',
  })
  assert.strictEqual(composed.output, '✨ [𝗦𝘁𝘂𝗱𝗶𝗼] ✨')
  assert.strictEqual(applyCustomStudioStyle('', { baseStyleId: 'bold-sans', decoratorId: 'hearts-sweet' }).output, '')
})

test('checkPlatformLimits counts UTF-16 code units accurately for Plane-1 Unicode math styles', () => {
  // '𝐁𝐨𝐥𝐝' is 4 graphemes, 8 UTF-16 code units
  const styled = '𝐁'.repeat(80)
  assert.strictEqual(segmentGraphemes(styled).length, 80)
  const limits = checkPlatformLimits(styled)
  const igBio = limits.find((l) => l.id === 'instagram-bio')!
  assert.strictEqual(igBio.used, 160)
  assert.strictEqual(igBio.status, 'over')
})
