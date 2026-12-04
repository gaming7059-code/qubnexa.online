import React from 'react'
import {
  Heart,
  MessageCircle,
  Bookmark,
  Share2,
  Music,
  MoreVertical,
  ThumbsUp,
  ThumbsDown,
  Repeat,
  Compass,
  Search,
  Cast,
  Scissors,
  Send,
  Camera,
  X,
} from 'lucide-react'
import type { ContentFormatPreset, ObstructionZone, SocialPlatformId } from './types'

interface PlatformUiOverlayProps {
  platformId: SocialPlatformId
  format: ContentFormatPreset
  zones: ObstructionZone[]
  opacity: number
}

/**
 * Renders simulated native mobile/player UI chrome for supported platforms
 * without blocking pointer interactions on the underlying stage.
 */
export const PlatformUiOverlay: React.FC<PlatformUiOverlayProps> = ({
  platformId,
  format,
  zones,
  opacity,
}) => {
  const isTikTok = platformId === 'tiktok' && format.aspectRatio === '9:16'
  const isIgReels = platformId === 'instagram' && format.id === 'ig-reels'
  const isIgStories = platformId === 'instagram' && format.id === 'ig-stories'
  const isFbReels = platformId === 'facebook' && format.id === 'fb-reels'
  const isFbStories = platformId === 'facebook' && format.id === 'fb-stories'
  const isYtShorts = platformId === 'youtube' && format.id === 'yt-shorts'
  const isYtThumb = platformId === 'youtube' && format.id === 'yt-thumbnail'
  const isWaStatus = platformId === 'whatsapp' && format.id === 'wa-status'
  const isSnapchat = platformId === 'snapchat' && format.aspectRatio === '9:16'

  const hasCustomMockup =
    isTikTok ||
    isIgReels ||
    isIgStories ||
    isFbReels ||
    isFbStories ||
    isYtShorts ||
    isYtThumb ||
    isWaStatus ||
    isSnapchat

  return (
    <div
      className="absolute inset-0 pointer-events-none flex flex-col justify-between p-3 transition-opacity duration-200 text-white"
      style={{ opacity: opacity / 100 }}
    >
      {isTikTok && (
        <>
          <div className="flex items-center justify-between text-xs font-semibold px-2 pt-1 text-white/90 drop-shadow">
            <Search className="h-4 w-4" />
            <div className="flex items-center gap-3">
              <span className="text-white/60">Following</span>
              <span className="font-bold border-b-2 border-white pb-0.5">For You</span>
            </div>
            <Compass className="h-4 w-4" />
          </div>

          <div className="absolute right-2.5 top-[38%] flex flex-col items-center gap-3 text-center">
            <div className="relative mb-1">
              <div className="w-8 h-8 rounded-full bg-slate-700 border-2 border-white flex items-center justify-center font-bold text-[10px] text-white">
                QX
              </div>
              <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-rose-500 text-white flex items-center justify-center text-[9px] font-bold">
                +
              </div>
            </div>
            <div className="flex flex-col items-center">
              <Heart className="h-4 w-4 fill-white" />
              <span className="text-[9px] font-semibold mt-0.5">842K</span>
            </div>
            <div className="flex flex-col items-center">
              <MessageCircle className="h-4 w-4 fill-white" />
              <span className="text-[9px] font-semibold mt-0.5">12K</span>
            </div>
            <div className="flex flex-col items-center">
              <Bookmark className="h-4 w-4 fill-white" />
              <span className="text-[9px] font-semibold mt-0.5">94K</span>
            </div>
            <div className="flex flex-col items-center">
              <Share2 className="h-4 w-4 fill-white" />
              <span className="text-[9px] font-semibold mt-0.5">28K</span>
            </div>
          </div>

          <div className="space-y-1 pb-0.5 pr-12 pl-1">
            <p className="text-xs font-bold drop-shadow">@creator_handle</p>
            <p className="text-[10px] text-white/90 drop-shadow line-clamp-2 leading-snug">
              Keep hooks inside the safe zone! #creator #safezone
            </p>
            <div className="flex items-center gap-1.5 text-[10px] text-white/80">
              <Music className="h-3 w-3" />
              <span className="truncate">Original Sound - Studio Beat</span>
            </div>
            <div className="pt-1 border-t border-white/20 flex items-center justify-between text-[9px] text-white/70 px-1">
              <span className="font-bold text-white">Home</span>
              <span>Friends</span>
              <span className="w-5 h-3.5 rounded bg-white text-black font-extrabold flex items-center justify-center text-[10px]">
                +
              </span>
              <span>Inbox</span>
              <span>Profile</span>
            </div>
          </div>
        </>
      )}

      {(isIgReels || isFbReels) && (
        <>
          <div className="flex items-center justify-between text-xs font-bold px-2 pt-1 drop-shadow">
            <span>{isFbReels ? 'Facebook Reels' : 'Reels'}</span>
            <div className="flex items-center gap-2">
              <Scissors className="h-3.5 w-3.5" />
              <MoreVertical className="h-3.5 w-3.5" />
            </div>
          </div>

          <div className="absolute right-2.5 top-[46%] flex flex-col items-center gap-3 text-center">
            <div className="flex flex-col items-center">
              <Heart className="h-4 w-4" />
              <span className="text-[9px] font-semibold mt-0.5">142K</span>
            </div>
            <div className="flex flex-col items-center">
              <MessageCircle className="h-4 w-4" />
              <span className="text-[9px] font-semibold mt-0.5">3.8K</span>
            </div>
            <div className="flex flex-col items-center">
              <Share2 className="h-4 w-4" />
              <span className="text-[9px] font-semibold mt-0.5">21K</span>
            </div>
            <MoreVertical className="h-4 w-4" />
          </div>

          <div className="space-y-1 pb-0.5 pr-12 pl-1">
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 rounded-full bg-gradient-to-tr from-amber-500 to-fuchsia-600 p-0.5">
                <div className="w-full h-full rounded-full bg-slate-900 flex items-center justify-center text-[8px] font-bold">
                  {isFbReels ? 'FB' : 'IG'}
                </div>
              </div>
              <span className="text-xs font-bold drop-shadow">creator_pro</span>
              <span className="px-2 py-0.5 rounded border border-white/60 text-[9px] font-semibold">
                Follow
              </span>
            </div>
            <p className="text-[10px] text-white/90 drop-shadow line-clamp-2 leading-snug">
              Keep captions clear of the bottom footer &amp; action icons.
            </p>
            <div className="pt-1 border-t border-white/20 flex items-center justify-around text-[9px] text-white/70">
              <span>Home</span>
              <span>Search</span>
              <span>+</span>
              <span className="font-bold text-white">Reels</span>
              <span>Profile</span>
            </div>
          </div>
        </>
      )}

      {(isIgStories || isFbStories || isWaStatus) && (
        <>
          <div className="space-y-2 px-1 pt-0.5 drop-shadow">
            <div className="grid grid-cols-3 gap-1">
              <div className="h-0.5 rounded-full bg-white" />
              <div className="h-0.5 rounded-full bg-white/40" />
              <div className="h-0.5 rounded-full bg-white/40" />
            </div>
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-slate-800 border border-white/70 flex items-center justify-center text-[9px] font-bold">
                  QX
                </div>
                <span className="font-semibold text-[11px]">
                  {isWaStatus ? 'My Status • 2m ago' : 'creator_story • 1h'}
                </span>
              </div>
              <X className="h-4 w-4 text-white/80" />
            </div>
          </div>

          <div className="flex items-center gap-2 px-1 pb-1">
            <div className="flex-1 rounded-full border border-white/50 bg-black/30 px-3 py-1.5 text-[10px] text-white/80">
              {isWaStatus ? 'Reply...' : 'Send message...'}
            </div>
            <Heart className="h-4 w-4 text-white/90" />
            <Send className="h-4 w-4 text-white/90" />
          </div>
        </>
      )}

      {isYtShorts && (
        <>
          <div className="flex items-center justify-between text-xs px-2 pt-1 drop-shadow">
            <span className="font-extrabold text-xs tracking-tight text-white flex items-center gap-1">
              <span className="text-red-500">▶</span> Shorts
            </span>
            <div className="flex items-center gap-2.5">
              <Search className="h-3.5 w-3.5" />
              <Cast className="h-3.5 w-3.5" />
              <MoreVertical className="h-3.5 w-3.5" />
            </div>
          </div>

          <div className="absolute right-2.5 top-[42%] flex flex-col items-center gap-2.5 text-center">
            <div className="flex flex-col items-center">
              <ThumbsUp className="h-4 w-4 fill-white" />
              <span className="text-[9px] font-semibold mt-0.5">95K</span>
            </div>
            <div className="flex flex-col items-center">
              <ThumbsDown className="h-4 w-4" />
              <span className="text-[8px] text-white/80">Dislike</span>
            </div>
            <div className="flex flex-col items-center">
              <MessageCircle className="h-4 w-4 fill-white" />
              <span className="text-[9px] font-semibold mt-0.5">1.2K</span>
            </div>
            <div className="flex flex-col items-center">
              <Share2 className="h-4 w-4" />
              <span className="text-[8px] text-white/80">Share</span>
            </div>
            <div className="flex flex-col items-center">
              <Repeat className="h-4 w-4" />
              <span className="text-[8px] text-white/80">Remix</span>
            </div>
          </div>

          <div className="space-y-1 pb-0.5 pr-12 pl-1">
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 rounded-full bg-red-700 flex items-center justify-center text-[8px] font-bold">
                YT
              </div>
              <span className="text-xs font-bold drop-shadow">@QubnexaMedia</span>
              <span className="px-2 py-0.5 rounded-full bg-white text-black text-[9px] font-bold">
                Subscribe
              </span>
            </div>
            <p className="text-[10px] text-white/95 drop-shadow line-clamp-2 leading-snug">
              YouTube Shorts safe area preview for creators #shorts
            </p>
            <div className="pt-1 border-t border-white/20 flex items-center justify-around text-[9px] text-white/70">
              <span>Home</span>
              <span className="font-bold text-white">Shorts</span>
              <span>+</span>
              <span>Subscriptions</span>
              <span>You</span>
            </div>
          </div>
        </>
      )}

      {isYtThumb && (
        <div className="mt-auto flex justify-end">
          <span className="rounded bg-black/85 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white">
            12:45
          </span>
        </div>
      )}

      {isSnapchat && (
        <>
          <div className="flex items-center justify-between text-xs px-1 pt-1 drop-shadow">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-full bg-yellow-400 text-black flex items-center justify-center text-[9px] font-extrabold">
                SC
              </div>
              <span className="font-bold text-[11px]">Spotlight Creator</span>
            </div>
            <Camera className="h-4 w-4 text-white/90" />
          </div>

          <div className="absolute right-2.5 top-[48%] flex flex-col items-center gap-3 text-center">
            <Heart className="h-4 w-4" />
            <Bookmark className="h-4 w-4" />
            <Share2 className="h-4 w-4" />
          </div>

          <div className="flex items-center justify-between gap-2 pr-10 pb-0.5 text-[10px]">
            <span className="font-semibold truncate">@snap_creator • Trending Sound</span>
            <span className="px-2.5 py-1 rounded-full bg-yellow-400 text-black font-bold shrink-0">
              Send
            </span>
          </div>
        </>
      )}

      {!hasCustomMockup &&
        zones
          .filter((z) => z.enabled)
          .map((zone) => (
            <div
              key={`ui-${zone.id}`}
              className="absolute border border-white/25 bg-slate-900/35 flex items-center justify-center px-1.5 text-[9px] font-semibold text-white/90 text-center"
              style={{
                left: `${zone.xPercent}%`,
                top: `${zone.yPercent}%`,
                width: `${zone.widthPercent}%`,
                height: `${zone.heightPercent}%`,
              }}
            >
              <span className="hidden sm:inline truncate">{zone.label}</span>
            </div>
          ))}
    </div>
  )
}
