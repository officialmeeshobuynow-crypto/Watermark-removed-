import { ArrowLeft, Download, Settings } from 'lucide-react';
import type { VideoMetadata } from '../types/watermark';

interface TopBarProps {
  hasVideo: boolean;
  metadata?: VideoMetadata | null;
  canExport?: boolean;
  isExporting?: boolean;
  onSelectFileClick: () => void;
  onReturnToStudio: () => void;
  onOpenSettings?: () => void;
  onQuickExport?: () => void;
}

function ClearFrameMark() {
  return (
    <div
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] shadow-lg shadow-blue-900/40"
      style={{ background: 'linear-gradient(135deg, #2563EB 0%, #10B981 100%)' }}
      aria-hidden="true"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 9V6a1 1 0 0 1 1-1h3" />
        <path d="M15 5h3a1 1 0 0 1 1 1v3" />
        <path d="M5 15v3a1 1 0 0 0 1 1h3" />
        <path d="M15 19h3a1 1 0 0 0 1-1v-3" />
        <path d="M12 8.2l1.1 2.7 2.7 1.1-2.7 1.1L12 15.8l-1.1-2.7L8.2 12l2.7-1.1z" fill="#FFFFFF" stroke="none" />
      </svg>
    </div>
  );
}

export function TopBar({
  hasVideo,
  metadata,
  canExport,
  isExporting,
  onSelectFileClick,
  onReturnToStudio,
  onOpenSettings,
  onQuickExport,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#252538]/75 bg-[#09090F]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {hasVideo && metadata ? (
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onSelectFileClick}
              aria-label="Open another video"
              title="Choose another video"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#2A2A3E] bg-[#161622] text-slate-200 hover:bg-[#1E1E2E] transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-semibold text-slate-50 max-w-[180px] sm:max-w-[280px]">
                {metadata.name}
              </div>
              <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                {metadata.width}×{metadata.height} · {metadata.fps} FPS
              </div>
            </div>
          </div>
        ) : (
          <a
            href="#studio"
            onClick={(e) => {
              e.preventDefault();
              onReturnToStudio();
            }}
            className="flex items-center gap-2.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-xl"
          >
            <ClearFrameMark />
            <div className="flex flex-col leading-tight">
              <span className="font-display text-[17px] font-bold tracking-tight text-slate-50">
                ClearFrame
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[9px] font-bold tracking-[0.14em] text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34D399]" aria-hidden="true" />
                OFFLINE STUDIO
              </span>
            </div>
          </a>
        )}

        <nav aria-label="Primary" className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
          <a
            href="#studio"
            onClick={(e) => {
              e.preventDefault();
              onReturnToStudio();
            }}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Studio
          </a>
          <a
            href="#quality-engine"
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Quality Engine
          </a>
          <a
            href="#privacy"
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Offline Privacy
          </a>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {hasVideo && onQuickExport ? (
            <button
              type="button"
              disabled={!canExport || isExporting}
              onClick={onQuickExport}
              className="cf-cta-primary inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3.5 py-2 font-display text-xs font-semibold text-white transition-all disabled:opacity-45 disabled:shadow-none whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isExporting ? 'Exporting...' : 'Export'}</span>
            </button>
          ) : (
            onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Studio settings"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#2A2A3E] bg-[#161622] text-slate-300 hover:bg-[#1E1E2E] hover:text-white transition-colors cursor-pointer"
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
              </button>
            )
          )}
        </div>
      </div>
    </header>
  );
}
