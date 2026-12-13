import { CheckCircle2, Download, Eraser, Play, Plus, Square, Trash2, Undo2, X } from 'lucide-react';
import type {
  ActiveTool,
  EraserStroke,
  ExportProgress,
  ExportResult,
  OutputFormat,
  QualityPreset,
  RemovalMode,
  VideoMetadata,
  WatermarkRegion,
} from '../types/watermark';
import { formatBitrate, formatBytes, formatDuration } from '../utils/format';
import { computeTargetBitrate } from '../utils/inpaint';

interface InspectorPanelProps {
  metadata: VideoMetadata;
  regions: WatermarkRegion[];
  selectedRegion: WatermarkRegion | null;
  eraserStrokes: EraserStroke[];
  activeTool: ActiveTool;
  eraserRadiusPx: number;
  eraserEraseMode: boolean;
  zoom: number;
  currentTime: number;
  exportFps: number;
  qualityPreset: QualityPreset;
  outputFormat: OutputFormat;
  exportProgress: ExportProgress;
  exportResult: ExportResult | null;
  onActiveToolChange: (tool: ActiveTool) => void;
  onEraserRadiusChange: (radiusPx: number) => void;
  onEraserEraseModeChange: (erase: boolean) => void;
  onUndoEraserStroke: () => void;
  onClearEraserStrokes: () => void;
  onZoomChange: (zoom: number) => void;
  onSelectRegion: (id: string) => void;
  onAddDefaultRegion: () => void;
  onUpdateRegion: (id: string, patch: Partial<WatermarkRegion>) => void;
  onDeleteRegion: (id: string) => void;
  onExportFpsChange: (fps: number) => void;
  onQualityPresetChange: (preset: QualityPreset) => void;
  onOutputFormatChange: (format: OutputFormat) => void;
  onStartExport: () => void;
  onCancelExport: () => void;
  onOpenPreviewModal: () => void;
}

export function InspectorPanel({
  metadata,
  regions,
  selectedRegion,
  eraserStrokes,
  activeTool,
  eraserRadiusPx,
  eraserEraseMode,
  zoom,
  currentTime,
  exportFps,
  qualityPreset,
  outputFormat,
  exportProgress,
  exportResult,
  onActiveToolChange,
  onEraserRadiusChange,
  onEraserEraseModeChange,
  onUndoEraserStroke,
  onClearEraserStrokes,
  onZoomChange,
  onSelectRegion,
  onAddDefaultRegion,
  onUpdateRegion,
  onDeleteRegion,
  onExportFpsChange,
  onQualityPresetChange,
  onOutputFormatChange,
  onStartExport,
  onCancelExport,
  onOpenPreviewModal,
}: InspectorPanelProps) {
  const isExporting =
    exportProgress.phase === 'preparing' ||
    exportProgress.phase === 'processing' ||
    exportProgress.phase === 'finalizing';

  const hasEdits = regions.length > 0 || eraserStrokes.length > 0;

  const targetBitrate = computeTargetBitrate(
    metadata.width,
    metadata.height,
    exportFps,
    qualityPreset
  );

  return (
    <aside
      aria-label="Watermark removal controls"
      className="flex w-full lg:w-[360px] shrink-0 flex-col border-t lg:border-t-0 lg:border-l border-zinc-800 bg-zinc-950"
    >
      <div className="border-b border-zinc-800 px-5 py-4">
        <h2 className="font-display text-sm font-semibold text-zinc-100">Source Properties</h2>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400 font-mono tabular-nums">
          <span>{metadata.width}×{metadata.height}</span>
          <span className="text-zinc-600" aria-hidden="true">·</span>
          <span>{formatBytes(metadata.sizeBytes)}</span>
          <span className="text-zinc-600" aria-hidden="true">·</span>
          <span>{metadata.hasAudio ? 'Audio Kept' : 'No Audio'}</span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/80">
        {/* Regions List */}
        <div className="px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-zinc-100">
              Watermark Masks ({regions.length})
            </h2>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onActiveToolChange('mask');
                onAddDefaultRegion();
              }}
              disabled={isExporting}
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:bg-zinc-800 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Mask</span>
            </button>
            <button
              type="button"
              onClick={() => onActiveToolChange('eraser')}
              disabled={isExporting}
              aria-pressed={activeTool === 'eraser'}
              className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                activeTool === 'eraser'
                  ? 'border-blue-500 bg-blue-600 text-white'
                  : 'border-zinc-700 bg-zinc-900 text-zinc-100 hover:bg-zinc-800'
              }`}
            >
              <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pencil Eraser</span>
            </button>
          </div>

          {regions.length === 0 ? (
            <p className="mt-2.5 text-xs leading-relaxed text-zinc-500">
              Draw a box on the frame to cover a watermark, or use the Pencil Eraser below for exact pixel-level removal.
            </p>
          ) : (
            <ul className="mt-3 space-y-1.5">
              {regions.map((reg) => {
                const selected = selectedRegion?.id === reg.id;
                const pxW = Math.round(reg.width * metadata.width);
                const pxH = Math.round(reg.height * metadata.height);
                return (
                  <li
                    key={reg.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 transition-colors ${
                      selected
                        ? 'border-blue-500/60 bg-blue-500/10'
                        : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onActiveToolChange('mask');
                        onSelectRegion(reg.id);
                      }}
                      className="flex flex-1 flex-col text-left min-w-0 cursor-pointer"
                    >
                      <span className="truncate text-xs font-medium text-zinc-100">{reg.label}</span>
                      <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                        {pxW}×{pxH} px · {reg.mode === 'smart-inpaint' ? 'Smart Inpaint' : reg.mode === 'patch-clone' ? 'Patch Clone' : 'Soft Blur'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={() => onDeleteRegion(reg.id)}
                      aria-label={`Delete ${reg.label}`}
                      className="flex h-7 w-7 items-center justify-center rounded text-zinc-400 hover:bg-zinc-800 hover:text-red-400 disabled:opacity-50 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Pencil Eraser Section (directly below Masks) */}
        <div className="px-5 py-4 space-y-3.5" data-testid="pencil-eraser-section">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-zinc-100">
              Pencil Eraser ({eraserStrokes.length})
            </h2>
            <div className="flex items-center gap-1 rounded-lg bg-zinc-900 p-0.5 border border-zinc-800">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => onActiveToolChange('mask')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeTool === 'mask'
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Square className="h-3 w-3" aria-hidden="true" />
                <span>Box</span>
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={() => onActiveToolChange('eraser')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeTool === 'eraser'
                    ? 'bg-blue-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Eraser className="h-3 w-3" aria-hidden="true" />
                <span>Pencil</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-900 p-1 border border-zinc-800">
            <button
              type="button"
              disabled={isExporting}
              onClick={() => {
                onActiveToolChange('eraser');
                onEraserEraseModeChange(true);
              }}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                eraserEraseMode
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Erase Watermark
            </button>
            <button
              type="button"
              disabled={isExporting}
              onClick={() => {
                onActiveToolChange('eraser');
                onEraserEraseModeChange(false);
              }}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                !eraserEraseMode
                  ? 'bg-emerald-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Restore Original
            </button>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <label htmlFor="eraser-size-range" className="font-medium text-zinc-400">
                Pencil Brush Size
              </label>
              <span className="font-mono text-zinc-300 tabular-nums">{eraserRadiusPx * 2} px</span>
            </div>
            <input
              id="eraser-size-range"
              type="range"
              min={2}
              max={40}
              step={1}
              disabled={isExporting}
              value={eraserRadiusPx}
              onChange={(e) => {
                onActiveToolChange('eraser');
                onEraserRadiusChange(Number(e.target.value));
              }}
              className="h-1.5 w-full cursor-pointer accent-blue-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-zinc-400">Zoom &amp; Erase</span>
              <span className="font-mono text-zinc-300 tabular-nums">{Math.round(zoom * 100)}%</span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[1, 2, 3, 4].map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => onZoomChange(level)}
                  className={`rounded-md border py-1 font-mono text-xs transition-colors cursor-pointer ${
                    Math.abs(zoom - level) < 0.1
                      ? 'border-blue-500 bg-blue-500/15 text-blue-300'
                      : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {level}×
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={isExporting}
              onClick={() => {
                onActiveToolChange('eraser');
                onZoomChange(zoom > 1.2 ? 1 : 2.5);
              }}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Eraser className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
              <span>{zoom > 1.2 ? 'Reset to 1× Full View' : 'Zoom 2.5× & Erase'}</span>
            </button>
          </div>

          {eraserStrokes.length > 0 && (
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                disabled={isExporting}
                onClick={onUndoEraserStroke}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Undo</span>
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={onClearEraserStrokes}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-red-400 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear Strokes</span>
              </button>
            </div>
          )}
        </div>

        {/* Selected Region Configuration */}
        {selectedRegion && (
          <div className="px-5 py-4 space-y-4">
            <h3 className="font-display text-sm font-semibold text-zinc-100">
              {selectedRegion.label} Settings
            </h3>

            <div>
              <span className="block text-xs font-medium text-zinc-400 mb-1.5">Removal Method</span>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-zinc-900 p-1 border border-zinc-800">
                {(
                  [
                    { id: 'smart-inpaint', label: 'Smart' },
                    { id: 'patch-clone', label: 'Clone' },
                    { id: 'soft-blur', label: 'Blur' },
                  ] as Array<{ id: RemovalMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    disabled={isExporting}
                    onClick={() => onUpdateRegion(selectedRegion.id, { mode: m.id })}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      selectedRegion.mode === m.id
                        ? 'bg-zinc-100 text-zinc-950'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="feather-range" className="font-medium text-zinc-400">
                  Edge Feathering
                </label>
                <span className="font-mono text-zinc-300 tabular-nums">{selectedRegion.feather} px</span>
              </div>
              <input
                id="feather-range"
                type="range"
                min={0}
                max={24}
                step={1}
                disabled={isExporting}
                value={selectedRegion.feather}
                onChange={(e) =>
                  onUpdateRegion(selectedRegion.id, { feather: Number(e.target.value) })
                }
                className="h-1.5 w-full cursor-pointer accent-blue-500"
              />
            </div>

            {selectedRegion.mode === 'patch-clone' && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
                    <label htmlFor="clone-x">Sample X</label>
                    <span className="font-mono tabular-nums">
                      {Math.round(selectedRegion.patchOffsetX * 100)}%
                    </span>
                  </div>
                  <input
                    id="clone-x"
                    type="range"
                    min={-0.4}
                    max={0.4}
                    step={0.01}
                    disabled={isExporting}
                    value={selectedRegion.patchOffsetX}
                    onChange={(e) =>
                      onUpdateRegion(selectedRegion.id, { patchOffsetX: Number(e.target.value) })
                    }
                    className="h-1.5 w-full cursor-pointer accent-blue-500"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
                    <label htmlFor="clone-y">Sample Y</label>
                    <span className="font-mono tabular-nums">
                      {Math.round(selectedRegion.patchOffsetY * 100)}%
                    </span>
                  </div>
                  <input
                    id="clone-y"
                    type="range"
                    min={-0.4}
                    max={0.4}
                    step={0.01}
                    disabled={isExporting}
                    value={selectedRegion.patchOffsetY}
                    onChange={(e) =>
                      onUpdateRegion(selectedRegion.id, { patchOffsetY: Number(e.target.value) })
                    }
                    className="h-1.5 w-full cursor-pointer accent-blue-500"
                  />
                </div>
              </div>
            )}

            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-400">Active Time Range</span>
                <label className="inline-flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={isExporting}
                    checked={selectedRegion.useFullDuration}
                    onChange={(e) =>
                      onUpdateRegion(selectedRegion.id, { useFullDuration: e.target.checked })
                    }
                    className="rounded border-zinc-700 bg-zinc-900 accent-blue-500"
                  />
                  <span>Full Video</span>
                </label>
              </div>

              {!selectedRegion.useFullDuration && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-500 mb-1">
                      <label htmlFor="region-start">Start (s)</label>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateRegion(selectedRegion.id, {
                            startTime: Number(currentTime.toFixed(2)),
                          })
                        }
                        className="text-blue-400 hover:underline cursor-pointer"
                      >
                        Use Current
                      </button>
                    </div>
                    <input
                      id="region-start"
                      type="number"
                      min={0}
                      max={metadata.duration}
                      step={0.1}
                      value={Number(selectedRegion.startTime.toFixed(2))}
                      onChange={(e) =>
                        onUpdateRegion(selectedRegion.id, { startTime: Number(e.target.value) })
                      }
                      className="w-full rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100 tabular-nums"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-500 mb-1">
                      <label htmlFor="region-end">End (s)</label>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateRegion(selectedRegion.id, {
                            endTime: Number(currentTime.toFixed(2)),
                          })
                        }
                        className="text-blue-400 hover:underline cursor-pointer"
                      >
                        Use Current
                      </button>
                    </div>
                    <input
                      id="region-end"
                      type="number"
                      min={0}
                      max={metadata.duration}
                      step={0.1}
                      value={Number(selectedRegion.endTime.toFixed(2))}
                      onChange={(e) =>
                        onUpdateRegion(selectedRegion.id, { endTime: Number(e.target.value) })
                      }
                      className="w-full rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100 tabular-nums"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Export & Quality Settings */}
        <div className="px-5 py-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-zinc-100">Output Quality</h3>
            <span className="font-mono text-xs text-zinc-400 tabular-nums">
              {formatBitrate(targetBitrate)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-900 p-1 border border-zinc-800">
            <button
              type="button"
              disabled={isExporting}
              onClick={() => onQualityPresetChange('native-max')}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                qualityPreset === 'native-max'
                  ? 'bg-blue-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Native Max
            </button>
            <button
              type="button"
              disabled={isExporting}
              onClick={() => onQualityPresetChange('high')}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                qualityPreset === 'high'
                  ? 'bg-blue-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              High Quality
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="output-format" className="block text-[11px] text-zinc-400 mb-1">
                Container
              </label>
              <select
                id="output-format"
                disabled={isExporting}
                value={outputFormat}
                onChange={(e) => onOutputFormatChange(e.target.value as OutputFormat)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
              >
                <option value="auto">Auto (Best Native)</option>
                <option value="mp4">MP4 (H.264)</option>
                <option value="webm">WebM (VP9)</option>
              </select>
            </div>

            <div>
              <label htmlFor="export-fps" className="block text-[11px] text-zinc-400 mb-1">
                Framerate
              </label>
              <select
                id="export-fps"
                disabled={isExporting}
                value={exportFps}
                onChange={(e) => onExportFpsChange(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              >
                <option value={24}>24 fps</option>
                <option value={25}>25 fps</option>
                <option value={30}>30 fps</option>
                <option value={50}>50 fps</option>
                <option value={60}>60 fps</option>
              </select>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-zinc-500">
            Exports locally at native {metadata.width}×{metadata.height} resolution with zero server uploads.
          </p>
        </div>
      </div>

      {/* Bottom Export Action / Progress / Result */}
      <div className="border-t border-zinc-800 bg-zinc-950 p-5 space-y-3">
        {exportProgress.phase === 'error' && exportProgress.errorMessage && (
          <div
            role="alert"
            className="rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs text-red-200"
          >
            {exportProgress.errorMessage}
          </div>
        )}

        {isExporting ? (
          <div className="space-y-2.5" data-testid="export-progress">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-200">
                {exportProgress.phase === 'preparing'
                  ? 'Preparing encoder...'
                  : exportProgress.phase === 'finalizing'
                    ? 'Muxing video & audio...'
                    : `Processing frame ${exportProgress.currentFrame} of ${exportProgress.totalFrames}`}
              </span>
              <span className="font-mono text-blue-400 tabular-nums">{exportProgress.percent}%</span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full bg-blue-500 transition-all duration-150"
                style={{ width: `${exportProgress.percent}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-zinc-500 font-mono tabular-nums">
              <span>Elapsed {formatDuration(exportProgress.elapsedMs / 1000)}</span>
              <button
                type="button"
                onClick={onCancelExport}
                className="inline-flex items-center gap-1 text-zinc-300 hover:text-white cursor-pointer"
              >
                <X className="h-3 w-3" aria-hidden="true" />
                <span>Cancel</span>
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={!hasEdits}
            onClick={onStartExport}
            className="flex min-h-11 w-full items-center justify-center rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:bg-zinc-800 disabled:text-zinc-500 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            {!hasEdits ? 'Select Mask or Erase First' : 'Remove Watermark & Export'}
          </button>
        )}

        {exportResult && !isExporting && (
          <div
            data-testid="export-result"
            className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-3.5 space-y-2.5"
          >
            <div className="flex items-center gap-2 text-emerald-400">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold">Clean Video Ready in {(exportResult.elapsedMs / 1000).toFixed(1)}s</span>
            </div>

            <div className="font-mono text-[11px] text-zinc-300 tabular-nums">
              {exportResult.width}×{exportResult.height} · {exportResult.fps} fps ·{' '}
              {formatBytes(exportResult.sizeBytes)} · {exportResult.container.toUpperCase()}
            </div>

            <div className="flex items-center gap-2">
              <a
                href={exportResult.url}
                download={exportResult.filename}
                className="flex flex-1 min-h-9 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download</span>
              </a>
              <button
                type="button"
                onClick={onOpenPreviewModal}
                className="flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Watch</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
