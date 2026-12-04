import test from 'node:test'
import assert from 'node:assert'
import { clampCanvasDimension, sanitizeFilename } from './safeZoneCanvas.ts'
import { PLATFORMS_DATA } from './platformsData.ts'

test('SafeZone: clampCanvasDimension preserves banner height 191 and clamps bounds', () => {
  assert.strictEqual(clampCanvasDimension(191, 1920), 191)
  assert.strictEqual(clampCanvasDimension(1128, 1080), 1128)
  assert.strictEqual(clampCanvasDimension(50, 1080), 100)
  assert.strictEqual(clampCanvasDimension(5000, 1080), 3840)
  assert.strictEqual(clampCanvasDimension(Number.NaN, 1080), 1080)
})

test('SafeZone: sanitizeFilename strips unsafe characters cleanly', () => {
  assert.strictEqual(sanitizeFilename('X (Twitter) Header 3:1'), 'x-twitter-header-3-1')
  assert.strictEqual(sanitizeFilename('!!!'), 'custom')
})

test('SafeZone: all platform presets have valid dimensions, safe areas, and specs', () => {
  const platforms = Object.values(PLATFORMS_DATA)
  assert.ok(platforms.length >= 16)

  for (const platform of platforms) {
    assert.ok(platform.formats.length > 0, `${platform.id} must have at least one format`)
    for (const fmt of platform.formats) {
      assert.ok(fmt.defaultWidth >= 100 && fmt.defaultWidth <= 3840, `${fmt.id} width invalid`)
      assert.ok(fmt.defaultHeight >= 100 && fmt.defaultHeight <= 3840, `${fmt.id} height invalid`)
      assert.ok(
        fmt.safeArea.topPercent + fmt.safeArea.bottomPercent < 100,
        `${fmt.id} vertical margins exceed 100%`
      )
      assert.ok(
        fmt.safeArea.leftPercent + fmt.safeArea.rightPercent < 100,
        `${fmt.id} horizontal margins exceed 100%`
      )
      assert.ok(
        fmt.specificationType === 'official' || fmt.specificationType === 'approximate',
        `${fmt.id} specificationType invalid`
      )
    }
  }

  // Verify required platform presets exist
  assert.ok(PLATFORMS_DATA.instagram.formats.some((f) => f.id === 'ig-reels'))
  assert.ok(PLATFORMS_DATA.instagram.formats.some((f) => f.id === 'ig-stories'))
  assert.ok(PLATFORMS_DATA.instagram.formats.some((f) => f.id === 'ig-feed-portrait'))
  assert.ok(PLATFORMS_DATA.facebook.formats.some((f) => f.id === 'fb-reels'))
  assert.ok(PLATFORMS_DATA.facebook.formats.some((f) => f.id === 'fb-stories'))
  assert.ok(PLATFORMS_DATA.facebook.formats.some((f) => f.id === 'fb-feed-square'))
  assert.ok(PLATFORMS_DATA.whatsapp.formats.some((f) => f.id === 'wa-status'))
  assert.ok(PLATFORMS_DATA.youtube.formats.some((f) => f.id === 'yt-shorts'))
  assert.ok(PLATFORMS_DATA.youtube.formats.some((f) => f.id === 'yt-thumbnail'))
  assert.ok(PLATFORMS_DATA.tiktok.formats.length >= 3)
  assert.ok(PLATFORMS_DATA.twitter.formats.length >= 4)
  assert.ok(PLATFORMS_DATA.linkedin.formats.length >= 5)
  assert.ok(PLATFORMS_DATA.pinterest.formats.length >= 2)
  assert.ok(PLATFORMS_DATA.snapchat.formats.length >= 1)
})
