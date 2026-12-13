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
  const regionLeftPct =
    selectedRegion && !selectedRegion.useFullDuration
      ? Math.max(0, Math.min(100, (selectedRegion.startTime / safeDuration) * 100))
      : 0;
  const regionWidthPct =
    selectedRegion && !selectedRegion.useFullDuration
      ? Math.max(1, Math.min(100 - regionLeftPct, ((selectedRegion.endTime - selectedRegion.startTime) / safeDuration) * 100))
      : 100;

  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-zinc-800 bg-zinc-950 px-4 py-3">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onStepFrame(-1)}
          aria-label="Step back one frame"
          title="Previous frame (Left arrow)"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause video' : 'Play video'}
          className="flex h-9 min-w-20 items-center justify-center gap-1.5 rounded-lg bg-zinc-100 px-3 text-xs font-semibold text-zinc-950 hover:bg-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {isPlaying ? (
            <>
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Play</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => onStepFrame(1)}
          aria-label="Step forward one frame"
          title="Next frame (Right arrow)"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="font-mono text-xs text-zinc-300 tabular-nums whitespace-nowrap shrink-0">
        <span>{formatDuration(currentTime)}</span>
        <span className="mx-1 text-zinc-600">/</span>
        <span className="text-zinc-500">{formatDuration(duration)}</span>
      </div>

      <div className="relative flex flex-1 items-center min-w-[160px]">
        {selectedRegion && !selectedRegion.useFullDuration && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-blue-500/35"
            style={{ left: `${regionLeftPct}%`, width: `${regionWidthPct}%` }}
          />
        )}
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
          className="relative z-10 h-2 w-full cursor-pointer appearance-none rounded-full bg-zinc-800 accent-blue-500"
        />
      </div>
    </div>
  );
}
