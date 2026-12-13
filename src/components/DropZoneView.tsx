import { useState, type DragEvent } from 'react';
import { Film, Upload } from 'lucide-react';

interface DropZoneViewProps {
  onFileSelected: (file: File) => void;
  onSelectFileClick: () => void;
  onLoadSampleClick: () => void;
  isLoading: boolean;
  isGeneratingSample: boolean;
  errorMessage: string | null;
}

export function DropZoneView({
  onFileSelected,
  onSelectFileClick,
  onLoadSampleClick,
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
    if (file) {
      onFileSelected(file);
    }
  };

  const busy = isLoading || isGeneratingSample;

  return (
    <section id="studio" className="mx-auto max-w-[1200px] px-6 pt-12 pb-6">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="font-display text-[clamp(2.1rem,4vw,3.25rem)] font-bold leading-[1.12] tracking-tight text-zinc-100 [text-wrap:balance]">
          Remove video watermarks offline without reducing quality.
        </h1>
        <p className="mt-4 text-base leading-relaxed text-zinc-400">
          Every frame stays on your device. Pixels outside your mask remain untouched at native resolution, framerate, and original audio.
        </p>
      </div>

      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        data-testid="dropzone"
        className={`mt-10 rounded-2xl border border-dashed p-10 md:p-14 transition-colors duration-150 ${
          isDragging
            ? 'border-blue-500 bg-blue-500/10'
            : 'border-zinc-700/80 bg-zinc-900/50 hover:border-zinc-600'
        }`}
      >
        <div className="mx-auto flex max-w-lg flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-blue-400">
            <Upload className="h-6 w-6" aria-hidden="true" />
          </div>

          <h2 className="mt-5 font-display text-xl font-semibold text-zinc-100">
            {isDragging ? 'Drop your video to open in ClearFrame' : 'Drag and drop a video file here'}
          </h2>
          <p className="mt-2 text-sm text-zinc-400">
            Works locally in your browser memory with MP4, MOV, WebM, and MKV files.
          </p>

          {errorMessage && (
            <div
              role="alert"
              className="mt-5 w-full rounded-lg border border-red-500/40 bg-red-950/40 px-4 py-2.5 text-sm text-red-200"
            >
              {errorMessage}
            </div>
          )}

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={onSelectFileClick}
              className="min-h-11 px-6 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              {isLoading ? 'Reading Video...' : 'Choose Video File'}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={onLoadSampleClick}
              className="min-h-11 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-zinc-200 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-60 border border-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <Film className="h-4 w-4 text-blue-400" aria-hidden="true" />
              {isGeneratingSample ? 'Preparing Sample...' : 'Try Sample Video'}
            </button>
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-zinc-500">
            <span>Native Resolution Kept</span>
            <span aria-hidden="true">·</span>
            <span>Zero Server Uploads</span>
            <span aria-hidden="true">·</span>
            <span>Audio Track Preserved</span>
          </div>
        </div>
      </div>
    </section>
  );
}
