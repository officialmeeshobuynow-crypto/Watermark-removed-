import { useState, type DragEvent } from 'react';
import { Film, Music2, Play, Plus, ShieldCheck, Tv, Upload } from 'lucide-react';
import { formatBytes, formatDuration } from '../utils/format';

export interface RecentExportItem {
  id: string;
  filename: string;
  width: number;
  height: number;
  durationSec: number;
  sizeBytes: number;
  container: string;
  createdAt: number;
}

interface DropZoneViewProps {
  onFileSelected: (file: File) => void;
  onSelectFileClick: () => void;
  onLoadSampleClick: () => void;
  onViewLibrary: () => void;
  recentExports: RecentExportItem[];
  isLoading: boolean;
  isGeneratingSample: boolean;
  errorMessage: string | null;
}

const THUMB_GRADIENTS = [
  'linear-gradient(135deg, #312E81 0%, #BE185D 55%, #F97316 100%)',
  'linear-gradient(135deg, #064E3B 0%, #0284C7 100%)',
  'linear-gradient(135deg, #1E1B4B 0%, #4F46E5 55%, #06B6D4 100%)',
  'linear-gradient(135deg, #3B0764 0%, #9333EA 60%, #EC4899 100%)',
];

export function DropZoneView({
  onFileSelected,
  onSelectFileClick,
  onLoadSampleClick,
  onViewLibrary,
  recentExports,
  isLoading,
  isGeneratingSample,
  errorMessage,
}: DropZoneViewProps) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFileSelected(file);
  };

  const busy = isLoading || isGeneratingSample;
  const displayItems = recentExports.slice(0, 2);

  return (
    <section
      id="studio"
      className="mx-auto w-full max-w-[1040px] px-4 pt-5 pb-28 sm:px-6 sm:pt-10 lg:pb-12"
    >
      {/* Hero */}
      <div className="mx-auto max-w-2xl text-left sm:text-center">
        <h1 className="font-display text-[30px] sm:text-[42px] font-bold leading-[1.12] tracking-[-0.03em] text-slate-50 [text-wrap:balance]">
          Erase watermarks.
          <br />
          <span className="bg-gradient-to-r from-white via-slate-100 to-blue-200 bg-clip-text text-transparent">
            Keep every pixel.
          </span>
        </h1>
        <p className="mt-2.5 text-[13.5px] sm:text-[15px] leading-relaxed text-slate-400">
          Remove logos &amp; stamps offline right on your phone with native quality and original audio.
        </p>
      </div>

      {/* Dashed Glass Import Card */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        data-testid="dropzone"
        className={`cf-import-card mx-auto mt-6 max-w-xl rounded-[24px] px-5 py-7 sm:px-8 sm:py-10 transition-all duration-200 ${
          isDragging ? 'border-blue-400 scale-[1.01] shadow-[0_0_40px_rgba(59,130,246,0.35)]' : ''
        }`}
      >
        <div className="flex flex-col items-center text-center">
          <div className="flex h-[62px] w-[62px] items-center justify-center rounded-full border border-blue-400/45 bg-blue-500/15 text-blue-400 shadow-[0_0_28px_rgba(59,130,246,0.28)]">
            <Upload className="h-6 w-6" aria-hidden="true" />
          </div>

          <h2 className="mt-4 font-display text-[17px] sm:text-xl font-semibold text-slate-50">
            {isDragging ? 'Drop your video here' : 'Import video from phone'}
          </h2>
          <p className="mt-1 font-mono text-[10.5px] tracking-wide text-slate-400">
            MP4 · MOV · WebM · MKV up to 4K
          </p>

          {errorMessage && (
            <div
              role="alert"
              className="mt-4 w-full rounded-xl border border-red-500/40 bg-red-950/50 px-3.5 py-2.5 text-xs text-red-200"
            >
              {errorMessage}
            </div>
          )}

          <div className="mt-6 flex w-full flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              disabled={busy}
              onClick={onSelectFileClick}
              className="cf-cta-primary flex min-h-12 flex-1 items-center justify-center gap-2 rounded-[14px] px-5 py-3 font-display text-[14px] font-semibold text-white transition-all disabled:opacity-60 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{isLoading ? 'Reading Video...' : 'Choose from Gallery'}</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={onLoadSampleClick}
              className="flex min-h-11 items-center justify-center gap-2 rounded-[12px] border border-slate-700/80 bg-slate-800/65 px-5 py-2.5 text-[12.5px] font-medium text-slate-200 hover:bg-slate-700/75 disabled:opacity-60 transition-colors cursor-pointer sm:min-h-12"
            >
              <Play className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
              <span>{isGeneratingSample ? 'Preparing Clip...' : 'Try Sample Clip'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 3-Column Feature Trust Cards */}
      <div className="mx-auto mt-5 grid max-w-xl grid-cols-3 gap-2.5 sm:gap-3.5">
        <div className="flex flex-col items-center gap-1.5 rounded-[14px] border border-[#232334] bg-[#12121B] px-2 py-3 text-center">
          <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <span className="text-[11px] font-bold text-slate-200">0 Uploads</span>
        </div>
        <div className="flex flex-col items-center gap-1.5 rounded-[14px] border border-[#232334] bg-[#12121B] px-2 py-3 text-center">
          <Tv className="h-4 w-4 text-blue-400" aria-hidden="true" />
          <span className="text-[11px] font-bold text-slate-200">4K Native</span>
        </div>
        <div className="flex flex-col items-center gap-1.5 rounded-[14px] border border-[#232334] bg-[#12121B] px-2 py-3 text-center">
          <Music2 className="h-4 w-4 text-violet-400" aria-hidden="true" />
          <span className="text-[11px] font-bold text-slate-200">Audio Kept</span>
        </div>
      </div>

      {/* Recent Projects Strip */}
      <div className="mx-auto mt-6 max-w-xl">
        <div className="mb-2.5 flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Recent Projects
          </h3>
          {recentExports.length > 0 && (
            <button
              type="button"
              onClick={onViewLibrary}
              className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
            >
              See all
            </button>
          )}
        </div>

        {displayItems.length > 0 ? (
          <div className="grid grid-cols-2 gap-2.5">
            {displayItems.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={onViewLibrary}
                className="flex flex-col gap-2 rounded-[14px] border border-[#232334] bg-[#12121B] p-1.5 pb-2.5 text-left transition-colors hover:border-blue-500/45 cursor-pointer"
              >
                <div
                  className="relative h-[68px] w-full overflow-hidden rounded-[10px]"
                  style={{ background: THUMB_GRADIENTS[idx % THUMB_GRADIENTS.length] }}
                >
                  <span className="absolute top-1.5 left-1.5 rounded-[5px] bg-[#064E3B]/90 px-1.5 py-0.5 font-mono text-[8px] font-bold tracking-wider text-emerald-300">
                    CLEANED
                  </span>
                  <Film className="absolute right-2 bottom-2 h-4 w-4 text-white/45" aria-hidden="true" />
                </div>
                <div className="px-1">
                  <div className="truncate text-[11px] font-bold text-slate-100">
                    {item.filename}
                  </div>
                  <div className="font-mono text-[9.5px] text-slate-500 tabular-nums">
                    {item.height}p · {formatDuration(item.durationSec)} · {formatBytes(item.sizeBytes)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <button
            type="button"
            onClick={onLoadSampleClick}
            className="flex w-full items-center justify-between gap-3 rounded-[14px] border border-[#232334] bg-[#12121B] px-3.5 py-3 text-left transition-colors hover:border-blue-500/40 cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="flex h-11 w-14 shrink-0 items-center justify-center rounded-[10px]"
                style={{ background: THUMB_GRADIENTS[0] }}
              >
                <Play className="h-4 w-4 text-white fill-white/90" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-slate-100">
                  No cleaned videos yet
                </div>
                <div className="text-[11px] text-slate-400">
                  Tap to test instantly with a sample clip
                </div>
              </div>
            </div>
            <span className="shrink-0 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono text-[9px] font-bold text-emerald-300">
              DEMO
            </span>
          </button>
        )}
      </div>
    </section>
  );
}
