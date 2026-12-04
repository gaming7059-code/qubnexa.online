import React from 'react'
import { ToolPageLayout } from '../../components/layout/ToolPageLayout'
import { FancyFontGenerator } from '../../tools/FancyFontGenerator/FancyFontGenerator'
import { ALL_TOOLS } from '../../data/toolsData'
import { FANCY_FONT_STYLES } from '../../utils/fancyFont'
import type { Tool } from '../../types/tools'

export const FancyFontGeneratorPage: React.FC = () => {
  const styleCount = FANCY_FONT_STYLES.length
  const tool: Tool = ALL_TOOLS.find((t) => t.slug === 'fancy-font-generator') || {
    id: 'fancy-font-generator',
    name: 'Fancy Font Generator — Universal Text Styling Studio',
    slug: 'fancy-font-generator',
    route: '/tools/fancy-font-generator',
    path: '/tools/fancy-font-generator',
    description:
      'Universal Unicode Text Styling Studio with 55+ copyable styles, symbol decorators, multilingual script preservation, custom presets, favorites, and social character limit checks.',
    primaryCategory: 'text-writing',
    secondaryCategories: ['utilities'],
    categoryId: 'text-writing',
    categoryIds: ['text-writing', 'utilities'],
    categoryName: 'Text & Writing Tools',
    icon: 'Sparkles',
    status: 'live',
    releaseOrder: 31,
    createdAt: '2026-11-13',
    isPopular: true,
    isNew: true,
    badge: '55+ Unicode Styles',
    tags: [
      'fancy font generator',
      'fancy text generator',
      'cool fonts',
      'aesthetic fonts',
      'copy paste fonts',
      'instagram font generator',
      'discord font generator',
      'cursive text generator',
      'gothic font generator',
      'unicode text studio',
    ],
    keywords: [
      'fancy font generator',
      'fancy text generator',
      'cool fonts',
      'aesthetic fonts',
      'copy paste fonts',
      'instagram font generator',
      'discord font generator',
      'cursive text generator',
      'gothic font generator',
      'unicode text studio',
    ],
  }

  const howToUseSteps = [
    'Input or Paste Multilingual Text: Type English, Bengali, Arabic, Devanagari, Cyrillic, Greek, Hebrew, CJK, Thai, or emojis above, or click a sample pill to preview live grapheme, word, and UTF-16 byte metrics.',
    'Browse 6 Categories, Favorites, or Recents: Filter across Classic, Decorative, Text Effects, Social Media, Symbol Decoration, and International styles, search by keyword, or click "Random Style".',
    'Customize & Save Presets: Open "Custom Composer" to combine any base Unicode transform with Hearts, Stars, Crowns, Brackets, or Borders, add custom prefixes/suffixes, and save reusable local presets.',
    'Verify Platform Limits & Compatibility: Check real-time Instagram, TikTok, Discord, WhatsApp, and X character budgets (accounting for Plane-1 UTF-16 code units) and inspect native script compatibility badges.',
    'One-Click Copy: Copy any individual card, your custom composed text, or all filtered styles locally in your browser without uploading data.',
  ]

  const formulas = [
    {
      title: 'Unicode Mathematical Alphanumerics Mapping',
      formula: 'Codepoint Target = Base Offset + (Char Code - ASCII Base)',
      explanation:
        'Converts Latin alphanumeric characters into standardized Unicode symbols residing in Plane 1 Supplementary Multilingual Plane (SMP, U+1D400–1D7FF).',
    },
    {
      title: 'Letterlike Symbol Exception Resolution',
      formula: 'Historic Symbol Exceptions ↦ {ℬ: U+212C, ℰ: U+2130, ℂ: U+2102, ℕ: U+2115, ℤ: U+2124}',
      explanation:
        'Automatically resolves pre-SMP Letterlike Symbols (U+2100–214F) to guarantee valid, displayable Unicode glyphs without fallback boxes or question marks.',
    },
    {
      title: 'Combining Diacritical Character Layers',
      formula: 'Grapheme Stack = Character + Combining Mark (e.g. U+0336 Strikethrough, U+0332 Underline)',
      explanation:
        'Appends non-spacing combining diacritics directly to individual glyphs, rendering authentic strikethrough, underline, and decorative line styles.',
    },
    {
      title: 'Grapheme Cluster & Emoji Segmentation',
      formula: 'Intl.Segmenter(..., { granularity: "grapheme" }) → Intact Clusters',
      explanation:
        'Segments input by extended grapheme clusters (with code-point fallback) so combining accents, ZWJ family emojis, and Bengali/Devanagari/CJK glyphs never split or corrupt.',
    },
  ]

  const examples = [
    {
      title: 'Instagram Profile Bio Styling',
      description: 'Styling a creator profile name and bio headline in clean Bold Serif or Cursive Script.',
      input: 'Alex Rivera • Digital Creator',
      output: '𝐀𝐥𝐞𝐱 𝐑𝐢𝐯𝐞𝐫𝐚 • 𝐃𝐢𝐠𝐢𝐭𝐚𝐥 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 or 𝒜𝓁ℯ𝓍 ℛ𝒾𝓋ℯ𝓇𝒶 • 𝒟𝒾ℊ𝒾𝓉𝒶𝓁 𝒞𝓇ℯ𝒶𝓉ℴ𝓇',
    },
    {
      title: 'Discord Server Tag & Clan Announcement',
      description: 'Giving high-impact Gothic Fraktur or Double Struck treatment to a gaming clan, server role, or event channel.',
      input: 'LEGENDARY CHAMPIONS',
      output: '𝕷𝕰𝕲𝕰𝕹𝕯𝕬𝕽𝖄 𝕮𝕳𝕬𝕸𝕻𝕴𝕺𝕹𝕾 or 𝕃𝔼𝔾𝔼ℕ𝔻𝔸ℝ𝕐 ℂℍ𝔸𝕄ℙ𝕀𝕆ℕ𝕊',
    },
    {
      title: 'TikTok & WhatsApp Aesthetic Caption',
      description: 'Adding bubble letters, sparkles, and sweet decorative frames to video captions and status updates.',
      input: 'Weekend Vibes',
      output: 'Ⓦⓔⓔⓚⓔⓝⓓ Ⓥⓘⓑⓔⓢ or ꧁ Weekend Vibes ꧂',
    },
  ]

  const faqs = [
    {
      question: 'How do fancy fonts work if no new font is installed?',
      answer:
        'Fancy fonts do not require downloading or installing any font files (.ttf, .otf) or software. They work by substituting standard keyboard letters with specialized characters from the universal Unicode standard (such as Mathematical Alphanumeric Symbols, Letterlike Symbols, and Enclosed Alphanumerics). Because these are standard Unicode characters recognized by operating systems, they can be copied and pasted across apps without losing their appearance.',
    },
    {
      question: 'Are these fancy fonts compatible with Instagram, TikTok, and Twitter/X?',
      answer:
        'Yes. Virtually all modern social platforms—including Instagram (bios, captions, reels), TikTok (profiles, comments), Twitter/X (tweets, display names), Discord (chat, channel names, nicknames), and WhatsApp (messages, status updates)—support Unicode characters. However, display names and bios offer full support, while account login handles (@username) often require standard alphanumeric characters.',
    },
    {
      question: 'What are the style categories available in this Universal Text Styling Studio?',
      answer:
        `The studio organizes ${styleCount} Unicode styles across six categories: Classic (Bold, Italic, Sans Serif, Serif Editorial, Monospace, Small Caps, Script, Fraktur, Double-Struck), Decorative (Gothic, Blackletter, Old English, Bubble, Negative Circled, Square, Parenthesized, Fullwidth, Upside Down, Mirror Text), Text Effects (Underline, Double Underline, Strikethrough, Slash, Overline, Dotted Text, Superscript, Subscript, Tiny Text, Zalgo/Glitch), Social Media (Instagram Bio, Facebook Names, TikTok Usernames, WhatsApp Stylish Text, Discord Profiles, Gaming Names, Clan Tags, Decorative Nicknames), Symbol Decoration (Hearts, Stars, Arrows, Flowers, Crowns, Brackets, Lines, Borders), and International (multilingual-safe frames for Bengali, Arabic, Devanagari, CJK, Cyrillic, Greek, Hebrew, and Thai).`,
    },
    {
      question: 'Why do some styles leave certain letters or numbers unchanged?',
      answer:
        'The Unicode Consortium has standardized complete mathematical alphabets for styles like Bold, Script, and Fraktur, but certain historical or linguistic subsets (such as Small Caps or Subscript) lack direct Unicode symbols for specific letters (like "q" or "x"). When an authentic Unicode character does not exist, the generator preserves the original character rather than introducing broken characters or unsupported placeholders.',
    },
    {
      question: 'How does the studio handle Bengali, Arabic, Devanagari, CJK, emojis, and combining marks?',
      answer:
        'It uses grapheme-cluster segmentation (Intl.Segmenter with safe fallback) and skips mathematical Latin substitutions on non-Latin characters. Bengali, Arabic, Hindi, Cyrillic, Greek, Hebrew, Japanese, Korean, Chinese, Thai, accented letters, and ZWJ emojis remain uncorrupted and can be framed safely with International and Symbol Decoration presets.',
    },
    {
      question: 'Can I copy all filtered styles at once or build custom presets?',
      answer:
        'Yes. Every card supports 1-click Copy and Favorite saving, "Copy All" copies all currently filtered styles at once, and the built-in Custom Composer lets you pair any base transform with symbol frames and custom prefixes/suffixes and save presets locally in your browser.',
    },
    {
      question: 'Is it safe to use fancy Unicode fonts in account usernames and passwords?',
      answer:
        'We recommend using fancy fonts for display names, profile bios, video captions, and chat messages, but not for core login usernames or passwords. Many authentication databases enforce strict ASCII-only rules for usernames, email addresses, and passwords, which can reject or misinterpret high-plane Unicode symbols.',
    },
    {
      question: 'Why do some devices or older phones display boxes or question marks?',
      answer:
        'Over 99% of modern smartphones (iOS, Android), tablets, and computers include broad Unicode font support. However, very old devices or outdated operating systems that lack updated font glyph packages may show fallback replacement symbols (often called "tofu", rectangular boxes, or question marks) for certain high-plane Plane 1 characters.',
    },
    {
      question: 'Does typing text into this tool transmit data to any server?',
      answer:
        'Text transformations are performed locally in your browser. The generator does not need to send your entered text to a backend service to produce the Unicode styles.',
    },
    {
      question: 'How do diacritical effects like strikethrough and underline work in Unicode?',
      answer:
        'Instead of altering the letter glyph itself, effects like strikethrough (U+0336), double strikethrough (U+033F), and underline (U+0332) use combining diacritical marks. The browser graphics renderer places these non-spacing marks directly over or under the preceding character, producing a continuous line across words when copied and pasted anywhere.',
    },
  ]

  const relatedSlugs = [
    'text-repeater',
    'text-inverter',
    'word-counter',
    'social-video-safe-zone-preview',
  ]

  return (
    <ToolPageLayout
      tool={tool}
      seoTitle={`Fancy Font Generator & Text Studio — ${styleCount} Unicode Styles | QUBNEXA`}
      seoDescription={`Generate ${styleCount} Unicode text styles across Classic, Decorative, Effects, Social Media, Symbol Decoration, and International modes with custom presets and platform limit checks.`}
      keywords="fancy font generator, aesthetic text generator, cool fonts copy paste, instagram fonts, cursive font generator, small caps generator, bubble text, fraktur font, discord text styles"
      howToUseSteps={howToUseSteps}
      formulas={formulas}
      examples={examples}
      faqs={faqs}
      relatedSlugs={relatedSlugs}
    >
      <FancyFontGenerator />
    </ToolPageLayout>
  )
}
