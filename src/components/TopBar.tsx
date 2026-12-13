interface TopBarProps {
  hasVideo: boolean;
  onSelectFileClick: () => void;
  onReturnToStudio: () => void;
}

export function TopBar({ hasVideo, onSelectFileClick, onReturnToStudio }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-3.5">
        <a
          href="#studio"
          onClick={(e) => {
            e.preventDefault();
            onReturnToStudio();
          }}
          className="font-display text-lg font-bold tracking-tight text-zinc-100 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
        >
          ClearFrame
        </a>

        <nav aria-label="Primary" className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-400">
          <a
            href="#studio"
            onClick={(e) => {
              e.preventDefault();
              onReturnToStudio();
            }}
            className="hover:text-zinc-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Studio
          </a>
          <a
            href="#quality-engine"
            className="hover:text-zinc-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Quality Engine
          </a>
          <a
            href="#privacy"
            className="hover:text-zinc-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Offline Privacy
          </a>
          <a
            href="#shortcuts"
            className="hover:text-zinc-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Shortcuts
          </a>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onSelectFileClick}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 active:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 cursor-pointer"
          >
            {hasVideo ? 'Replace Video' : 'Open Video'}
          </button>
        </div>
      </div>
    </header>
  );
}
