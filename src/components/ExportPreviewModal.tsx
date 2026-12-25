import { useEffect } from 'react';
import { Check, FolderOpen, Plus, Share2, X } from 'lucide-react';
import type { ExportResult } from '../types/watermark';
import { formatBytes } from '../utils/format';

interface ExportPreviewModalProps {
  result: ExportResult;
  onClose: () => void;
  onEditAnother?: () => void;
}

export function ExportPreviewModal({
  result,
  onClose,
  onEditAnother,
}: ExportPreviewModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const isAndroidApp =
    typeof document !== 'undefined' &&
    document.documentElement.dataset.androidApp === '1';

  const handleShare = async () => {
    const bridge = (window as unknown as {
      AndroidBridge?: { shareLastSaved?: () => boolean };
    }).AndroidBridge;

    if (bridge?.shareLastSaved && bridge.shareLastSaved()) {
      return;
    }

    if (navigator.share) {
      try {
        await navigator.share({
          title: result.filename,
          text: 'Cleaned offline with ClearFrame',
        });
      } catch {
        // User dismissed share sheet
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-preview-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md sm:max-w-lg max-h-[96vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] border border-[#2A2A40] bg-[#09090F] shadow-2xl"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 80% 35% at 50% 0%, rgba(16, 185, 129, 0.22) 0%, rgba(16, 185, 129, 0) 72%)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-2">
          <h2
            id="export-preview-title"
            className="font-display text-base font-bold text-slate-50"
          >
            Export Complete
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="flex h-8.5 w-8.5 items-center justify-center rounded-xl border border-[#2A2A3E] bg-[#161622] text-slate-300 hover:bg-[#222233] hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-5 pb-6 space-y-4">
          {/* Success Hero Halo */}
          <div className="flex flex-col items-center text-center pt-1">
            <div className="flex h-16 w-16 items-center justify-center rounded-full border-[1.5px] border-emerald-400/55 bg-emerald-500/15 text-emerald-400 shadow-[0_10px_28px_rgba(16,185,129,0.35)]">
              <Check className="h-7 w-7 stroke-[2.5]" aria-hidden="true" />
            </div>
            <h3 className="mt-3 font-display text-[22px] font-bold tracking-tight text-slate-50">
              Watermark Removed!
            </h3>
            <span className="mt-1.5 inline-flex items-center rounded-full border border-emerald-500/45 bg-[#064E3B]/70 px-3 py-1 font-mono text-[9.5px] font-bold tracking-[0.08em] text-emerald-300 tabular-nums">
              CLEANED IN {(result.elapsedMs / 1000).toFixed(1)}s · ZERO LOSS
            </span>
          </div>

          {/* Rounded Clean Video Preview Card */}
          <div className="relative overflow-hidden rounded-[20px] border border-emerald-400/35 bg-black shadow-lg">
            <video
              src={result.url}
              controls
              autoPlay
              playsInline
              className="max-h-[34vh] w-full object-contain bg-black"
            />
            <div className="flex items-center justify-between gap-3 border-t border-white/10 bg-[#09090F]/92 px-3.5 py-2">
              <span className="truncate text-[11px] font-bold text-slate-100">
                {result.filename}
              </span>
              <span className="shrink-0 font-mono text-[10px] font-bold text-emerald-300 tabular-nums">
                {formatBytes(result.sizeBytes)} · {result.container.toUpperCase()}
              </span>
            </div>
          </div>

          {/* 2x2 Quality Bento Grid */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-[14px] border border-[#252538] bg-[#12121B] px-3.5 py-3">
              <div className="font-mono text-[9px] font-medium tracking-[0.08em] text-slate-500">
                RESOLUTION
              </div>
              <div className="mt-1 font-display text-[13px] font-semibold text-slate-50 tabular-nums">
                {result.width}×{result.height}
              </div>
            </div>
            <div className="rounded-[14px] border border-[#252538] bg-[#12121B] px-3.5 py-3">
              <div className="font-mono text-[9px] font-medium tracking-[0.08em] text-slate-500">
                AUDIO TRACK
              </div>
              <div className="mt-1 font-display text-[13px] font-semibold text-emerald-400">
                {result.audioPreserved ? 'AAC Kept' : 'Video Only'}
              </div>
            </div>
            <div className="rounded-[14px] border border-[#252538] bg-[#12121B] px-3.5 py-3">
              <div className="font-mono text-[9px] font-medium tracking-[0.08em] text-slate-500">
                SAVED TO
              </div>
              <div className="mt-1 truncate font-display text-[13px] font-semibold text-blue-400">
                {isAndroidApp ? 'Movies/ClearFrame' : 'Downloads'}
              </div>
            </div>
            <div className="rounded-[14px] border border-[#252538] bg-[#12121B] px-3.5 py-3">
              <div className="font-mono text-[9px] font-medium tracking-[0.08em] text-slate-500">
                PRIVACY
              </div>
              <div className="mt-1 font-display text-[13px] font-semibold text-violet-400">
                100% On-Device
              </div>
            </div>
          </div>

          {/* Primary & Secondary Action Buttons */}
          <div className="space-y-2.5 pt-1">
            <a
              href={result.url}
              download={result.filename}
              className="cf-cta-emerald flex min-h-12 w-full items-center justify-center gap-2 rounded-[14px] px-4 py-3 font-display text-sm font-bold text-white transition-all"
            >
              <FolderOpen className="h-4 w-4" aria-hidden="true" />
              <span>{isAndroidApp ? 'Save to Gallery' : 'Download Clean Video'}</span>
            </a>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void handleShare()}
                className="flex min-h-11 items-center justify-center gap-1.5 rounded-[13px] border border-[#2C2C42] bg-[#161622] px-3 py-2 text-xs font-bold text-slate-100 hover:bg-[#1F1F30] transition-colors cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
                <span>Share Video</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditAnother?.();
                }}
                className="flex min-h-11 items-center justify-center gap-1.5 rounded-[13px] border border-[#2C2C42] bg-[#161622] px-3 py-2 text-xs font-bold text-slate-100 hover:bg-[#1F1F30] transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-slate-200" aria-hidden="true" />
                <span>Edit Another</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
