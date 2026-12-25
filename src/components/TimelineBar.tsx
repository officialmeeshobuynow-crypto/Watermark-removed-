import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { formatDuration } from '../utils/format';
import type { WatermarkRegion } from '../types/watermark';

interface TimelineBarProps {
  currentTime: number;
  duration: number;
  fps: number;
  isPlaying: boolean;
  selectedRegion: WatermarkRegion | null;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onStepFrame: (delta: -1 | 1) => void;
}

export function TimelineBar({
  currentTime,
  duration,
  fps,
  isPlaying,
  selectedRegion,
  onTogglePlay,
  onSeek,
  onStepFrame,
}: TimelineBarProps) {
  const safeDuration = Math.max(0.1, duration);
  const progressPct = Math.max(0, Math.min(100, (currentTime / safeDuration) * 100));
  const regionLeftPct =
    selectedRegion && !selectedRegion.useFullDuration
      ? Math.max(0, Math.min(100, (selectedRegion.startTime / safeDuration) * 100))
      : 0;
  const regionWidthPct =
    selectedRegion && !selectedRegion.useFullDuration
      ? Math.max(2, Math.min(100 - regionLeftPct, ((selectedRegion.endTime - selectedRegion.startTime) / safeDuration) * 100))
      : 100;

  return (
    <div className="px-3 pb-3 pt-1 sm:px-4">
      <div className="rounded-[16px] border border-[#252538] bg-[#12121B] px-3.5 py-3 space-y-2.5 shadow-lg shadow-black/30">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause video' : 'Play video'}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-50 text-[#09090F] hover:bg-white transition-transform active:scale-95 cursor-pointer shrink-0"
            >
              {isPlaying ? (
                <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current ml-0.5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onStepFrame(-1)}
              aria-label="Step back one frame"
              title="Previous frame"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#252538] bg-[#191926] text-slate-300 hover:bg-[#222233] hover:text-white transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onStepFrame(1)}
              aria-label="Step forward one frame"
              title="Next frame"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#252538] bg-[#191926] text-slate-300 hover:bg-[#222233] hover:text-white transition-colors cursor-pointer"
            >
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="font-mono text-[11px] font-semibold text-slate-200 tabular-nums whitespace-nowrap">
            <span>{formatDuration(currentTime)}</span>
            <span className="mx-1 text-slate-600">/</span>
            <span className="text-slate-500">{formatDuration(duration)}</span>
          </div>
        </div>

        {/* Filmstrip Track with Cobalt-Emerald Active Mask Range */}
        <div className="relative flex h-8 w-full items-center overflow-hidden rounded-[9px] bg-[#1E293B]/60 px-1">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 h-3 -translate-y-1/2 rounded-[4px] opacity-90"
            style={{
              left: `${regionLeftPct}%`,
              width: `${regionWidthPct}%`,
              background: 'linear-gradient(90deg, #3B82F6 0%, #10B981 100%)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-[2.5px] bg-white shadow-[0_0_8px_rgba(255,255,255,0.85)]"
            style={{ left: `calc(${progressPct}% - 1px)` }}
          />
          <label htmlFor="video-scrubber" className="sr-only">
            Video timeline position
          </label>
          <input
            id="video-scrubber"
            type="range"
            min={0}
            max={safeDuration}
            step={1 / Math.max(15, fps)}
            value={Math.min(currentTime, safeDuration)}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="relative z-10 h-full w-full cursor-pointer opacity-0"
          />
        </div>
      </div>
    </div>
  );
}
