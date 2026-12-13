import { useEffect } from 'react';
import { Download, X } from 'lucide-react';
import type { ExportResult } from '../types/watermark';
import { formatBytes } from '../utils/format';

interface ExportPreviewModalProps {
  result: ExportResult;
  onClose: () => void;
}

export function ExportPreviewModal({ result, onClose }: ExportPreviewModalProps) {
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-preview-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-zinc-800 px-5 py-3.5">
          <div className="min-w-0">
            <h2 id="export-preview-title" className="truncate font-display text-sm font-semibold text-zinc-100">
              {result.filename}
            </h2>
            <p className="mt-0.5 font-mono text-xs text-zinc-400 tabular-nums">
              {result.width}×{result.height} · {result.fps} fps · {formatBytes(result.sizeBytes)} ·{' '}
              {result.audioPreserved ? 'Audio preserved' : 'Video only'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="bg-black flex items-center justify-center p-3 sm:p-4">
          <video
            src={result.url}
            controls
            autoPlay
            playsInline
            className="max-h-[60vh] w-full max-w-full object-contain rounded"
          />
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-zinc-800 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-zinc-300 hover:text-white rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            Back to Editor
          </button>
          <a
            href={result.url}
            download={result.filename}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download Clean Video</span>
          </a>
        </div>
      </div>
    </div>
  );
}
