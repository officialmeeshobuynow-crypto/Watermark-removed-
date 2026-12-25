import {
  CheckCircle2,
  Download,
  Eraser,
  Play,
  Plus,
  SlidersHorizontal,
  Square,
  Trash2,
  Undo2,
  Volume2,
  X,
  ZoomIn,
} from 'lucide-react';
import { useState } from 'react';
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

type DockTab = 'mask' | 'eraser' | 'zoom' | 'export';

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
  const [dockTab, setDockTab] = useState<DockTab>(activeTool === 'eraser' ? 'eraser' : 'mask');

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

  const selectTab = (tab: DockTab) => {
    setDockTab(tab);
    if (tab === 'mask') onActiveToolChange('mask');
    if (tab === 'eraser') onActiveToolChange('eraser');
  };

  const sliderGradient = (val: number, min: number, max: number) => {
    const pct = Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
    return `linear-gradient(90deg, #3B82F6 0%, #10B981 ${pct}%, #27273B ${pct}%, #27273B 100%)`;
  };

  return (
    <aside
      aria-label="Watermark removal controls"
      className="flex w-full lg:w-[376px] shrink-0 flex-col rounded-t-[26px] lg:rounded-none border-t border-[#2A2A40] lg:border-t-0 lg:border-l bg-[#12121C] shadow-[0_-12px_40px_rgba(0,0,0,0.45)] lg:shadow-none"
    >
      {/* Mobile Grabber Handle */}
      <div className="flex justify-center pt-2.5 pb-1 lg:hidden" aria-hidden="true">
        <div className="h-1 w-9 rounded-full bg-slate-600/70" />
      </div>

      {/* 4 Tool Dock Tabs */}
      <div className="grid grid-cols-4 gap-2 px-4 pt-2 pb-3">
        {(
          [
            { id: 'mask', label: 'Box Mask', icon: Square },
            { id: 'eraser', label: 'Eraser', icon: Eraser },
            { id: 'zoom', label: `Zoom ${zoom > 1 ? `${zoom}×` : ''}`.trim(), icon: ZoomIn },
            { id: 'export', label: 'Quality', icon: SlidersHorizontal },
          ] as Array<{ id: DockTab; label: string; icon: typeof Square }>
        ).map(({ id, label, icon: Icon }) => {
          const isActive = dockTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => selectTab(id)}
              className={`flex flex-col items-center gap-1 rounded-[13px] border py-2.5 px-1 text-[10.5px] transition-all cursor-pointer ${
                isActive
                  ? 'border-blue-400/65 bg-blue-500/20 font-bold text-sky-100 shadow-[0_0_16px_rgba(59,130,246,0.2)]'
                  : 'border-[#2A2A3E] bg-[#1A1A28] font-medium text-slate-400 hover:text-slate-100'
              }`}
            >
              <Icon className={`h-4 w-4 ${isActive ? 'text-blue-400' : ''}`} aria-hidden="true" />
              <span className="truncate max-w-full">{label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      <div className="flex-1 overflow-y-auto px-4 pb-3 space-y-3.5">
        {dockTab === 'mask' && (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[9.5px] font-bold tracking-[0.08em] text-slate-400">
                  MASKS ({regions.length})
                </span>
                <span className="rounded bg-[#1B1B2A] px-1.5 py-0.5 font-mono text-[9px] text-slate-400 tabular-nums">
                  {metadata.width}×{metadata.height}
                </span>
              </div>
              <button
                type="button"
                disabled={isExporting}
                onClick={() => {
                  onActiveToolChange('mask');
                  onAddDefaultRegion();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-blue-500/45 bg-blue-500/15 px-2.5 py-1 text-[11px] font-semibold text-blue-300 hover:bg-blue-500/25 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>Add Mask</span>
              </button>
            </div>

            {regions.length > 0 && (
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {regions.map((reg) => {
                  const selected = selectedRegion?.id === reg.id;
                  return (
                    <div
                      key={reg.id}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 transition-colors ${
                        selected
                          ? 'border-blue-400/70 bg-blue-500/15 text-slate-50'
                          : 'border-[#252538] bg-[#191926] text-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onActiveToolChange('mask');
                          onSelectRegion(reg.id);
                        }}
                        className="text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                      >
                        {reg.label}
                      </button>
                      <button
                        type="button"
                        disabled={isExporting}
                        onClick={() => onDeleteRegion(reg.id)}
                        aria-label={`Delete ${reg.label}`}
                        className="text-slate-400 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {selectedRegion ? (
              <div className="space-y-3.5">
                <div>
                  <span className="block font-mono text-[9.5px] font-bold tracking-[0.08em] text-slate-500 mb-2">
                    REMOVAL METHOD
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'smart-inpaint', label: 'Smart Inpaint' },
                        { id: 'patch-clone', label: 'Patch Clone' },
                        { id: 'soft-blur', label: 'Soft Blur' },
                      ] as Array<{ id: RemovalMode; label: string }>
                    ).map((m) => {
                      const active = selectedRegion.mode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          disabled={isExporting}
                          onClick={() => onUpdateRegion(selectedRegion.id, { mode: m.id })}
                          className={`rounded-[10px] py-2 px-1.5 text-[11px] font-bold transition-all whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-slate-50 text-[#09090F] shadow-sm'
                              : 'border border-[#2E2E44] bg-[#1B1B2A] text-slate-300 hover:text-white'
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-2">
                    <label htmlFor="feather-range" className="font-medium text-slate-300">
                      Edge Feathering
                    </label>
                    <span className="font-mono text-[11px] font-bold text-blue-400 tabular-nums">
                      {selectedRegion.feather} px
                    </span>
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
                    style={{ background: sliderGradient(selectedRegion.feather, 0, 24) }}
                    className="cf-slider w-full cursor-pointer"
                  />
                </div>

                {selectedRegion.mode === 'patch-clone' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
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
                        className="cf-slider w-full cursor-pointer"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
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
                        className="cf-slider w-full cursor-pointer"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-2 rounded-[12px] border border-[#252538] bg-[#161624] px-3 py-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-300">Active Time Range</span>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={isExporting}
                        checked={selectedRegion.useFullDuration}
                        onChange={(e) =>
                          onUpdateRegion(selectedRegion.id, { useFullDuration: e.target.checked })
                        }
                        className="rounded border-slate-700 bg-slate-900 accent-blue-500"
                      />
                      <span>Full Video</span>
                    </label>
                  </div>

                  {!selectedRegion.useFullDuration && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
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
                            Now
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
                          className="w-full rounded-lg border border-[#2A2A3E] bg-[#0F0F18] px-2.5 py-1.5 font-mono text-xs text-slate-100 tabular-nums"
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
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
                            Now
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
                          className="w-full rounded-lg border border-[#2A2A3E] bg-[#0F0F18] px-2.5 py-1.5 font-mono text-xs text-slate-100 tabular-nums"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-[14px] border border-dashed border-[#2E2E46] bg-[#161624]/70 px-4 py-3.5 text-center">
                <p className="text-xs text-slate-400">
                  Drag directly on the video frame to cover a watermark, or tap <strong className="text-slate-200">Add Mask</strong> above.
                </p>
              </div>
            )}
          </>
        )}

        {dockTab === 'eraser' && (
          <div className="space-y-3.5" data-testid="pencil-eraser-section">
            <div className="grid grid-cols-2 gap-1.5 rounded-[12px] border border-[#252538] bg-[#161624] p-1">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => {
                  onActiveToolChange('eraser');
                  onEraserEraseModeChange(true);
                }}
                className={`rounded-[9px] py-2 text-xs font-bold transition-colors cursor-pointer ${
                  eraserEraseMode
                    ? 'bg-slate-50 text-[#09090F]'
                    : 'text-slate-400 hover:text-white'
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
                className={`rounded-[9px] py-2 text-xs font-bold transition-colors cursor-pointer ${
                  !eraserEraseMode
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Restore Original
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <label htmlFor="eraser-size-range" className="font-medium text-slate-300">
                  Brush Size
                </label>
                <span className="font-mono text-[11px] font-bold text-blue-400 tabular-nums">
                  {eraserRadiusPx * 2} px
                </span>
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
                style={{ background: sliderGradient(eraserRadiusPx, 2, 40) }}
                className="cf-slider w-full cursor-pointer"
              />
            </div>

            {eraserStrokes.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={onUndoEraserStroke}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#2C2C42] bg-[#191926] py-2 text-xs font-semibold text-slate-200 hover:bg-[#222234] cursor-pointer"
                >
                  <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Undo</span>
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={onClearEraserStrokes}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#2C2C42] bg-[#191926] py-2 text-xs font-semibold text-slate-200 hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear ({eraserStrokes.length})</span>
                </button>
              </div>
            )}
          </div>
        )}

        {dockTab === 'zoom' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">Canvas Zoom</span>
              <span className="font-mono text-[11px] font-bold text-blue-400 tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[1, 2, 3, 4].map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => onZoomChange(level)}
                  className={`rounded-xl border py-2.5 font-mono text-xs font-bold transition-colors cursor-pointer ${
                    Math.abs(zoom - level) < 0.1
                      ? 'border-blue-400/70 bg-blue-500/20 text-blue-300'
                      : 'border-[#252538] bg-[#191926] text-slate-400 hover:text-white'
                  }`}
                >
                  {level}×
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400">
              Zoom in to place masks or paint eraser strokes with pixel precision.
            </p>
          </div>
        )}

        {dockTab === 'export' && (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Volume2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                <span>{metadata.hasAudio ? 'Original Audio Kept' : 'No Audio Track'}</span>
              </span>
              <span className="font-mono text-[11px] font-semibold text-blue-400 tabular-nums">
                {formatBitrate(targetBitrate)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 rounded-[12px] border border-[#252538] bg-[#161624] p-1">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => onQualityPresetChange('native-max')}
                className={`rounded-[9px] py-2 text-xs font-bold transition-colors cursor-pointer ${
                  qualityPreset === 'native-max'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Native Max
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={() => onQualityPresetChange('high')}
                className={`rounded-[9px] py-2 text-xs font-bold transition-colors cursor-pointer ${
                  qualityPreset === 'high'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                High Quality
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="output-format" className="block font-mono text-[9.5px] text-slate-500 mb-1">
                  CONTAINER
                </label>
                <select
                  id="output-format"
                  disabled={isExporting}
                  value={outputFormat}
                  onChange={(e) => onOutputFormatChange(e.target.value as OutputFormat)}
                  className="w-full rounded-xl border border-[#2A2A3E] bg-[#191926] px-2.5 py-2 text-xs text-slate-100"
                >
                  <option value="auto">Auto (Native)</option>
                  <option value="mp4">MP4 (H.264)</option>
                  <option value="webm">WebM (VP9)</option>
                </select>
              </div>
              <div>
                <label htmlFor="export-fps" className="block font-mono text-[9.5px] text-slate-500 mb-1">
                  FRAMERATE
                </label>
                <select
                  id="export-fps"
                  disabled={isExporting}
                  value={exportFps}
                  onChange={(e) => onExportFpsChange(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#2A2A3E] bg-[#191926] px-2.5 py-2 font-mono text-xs text-slate-100"
                >
                  <option value={24}>24 fps</option>
                  <option value={25}>25 fps</option>
                  <option value={30}>30 fps</option>
                  <option value={50}>50 fps</option>
                  <option value={60}>60 fps</option>
                </select>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Export Action / Progress / Result */}
      <div className="border-t border-[#252538]/80 px-4 pt-3 pb-4 space-y-2.5">
        {exportProgress.phase === 'error' && exportProgress.errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200"
          >
            {exportProgress.errorMessage}
          </div>
        )}

        {isExporting ? (
          <div className="space-y-2" data-testid="export-progress">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-100">
                {exportProgress.phase === 'preparing'
                  ? 'Preparing encoder...'
                  : exportProgress.phase === 'finalizing'
                    ? 'Finalizing video...'
                    : `Frame ${exportProgress.currentFrame} / ${exportProgress.totalFrames}`}
              </span>
              <span className="font-mono font-bold text-blue-400 tabular-nums">
                {exportProgress.percent}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#252538]">
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{
                  width: `${exportProgress.percent}%`,
                  background: 'linear-gradient(90deg, #3B82F6 0%, #10B981 100%)',
                }}
              />
            </div>
            <div className="flex items-center justify-between font-mono text-[10.5px] text-slate-400 tabular-nums">
              <span>Elapsed {formatDuration(exportProgress.elapsedMs / 1000)}</span>
              <button
                type="button"
                onClick={onCancelExport}
                className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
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
            className="cf-cta-primary flex min-h-12 w-full items-center justify-center rounded-[14px] px-4 py-3 font-display text-[13.5px] font-bold text-white transition-all disabled:bg-none disabled:bg-[#222232] disabled:text-slate-500 disabled:shadow-none cursor-pointer"
          >
            {!hasEdits ? 'Select Mask or Erase First' : 'Remove Watermark & Export'}
          </button>
        )}

        {exportResult && !isExporting && (
          <div
            data-testid="export-result"
            className="flex items-center justify-between gap-2 rounded-[14px] border border-emerald-500/40 bg-[#064E3B]/35 px-3.5 py-2.5"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate text-[11.5px] font-bold">
                  Ready in {(exportResult.elapsedMs / 1000).toFixed(1)}s
                </span>
              </div>
              <div className="font-mono text-[10px] text-slate-300 tabular-nums">
                {formatBytes(exportResult.sizeBytes)} · {exportResult.container.toUpperCase()}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <a
                href={exportResult.url}
                download={exportResult.filename}
                aria-label="Download clean video"
                className="cf-cta-emerald inline-flex h-9 items-center gap-1 rounded-[10px] px-3 text-[11.5px] font-bold text-white"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save</span>
              </a>
              <button
                type="button"
                onClick={onOpenPreviewModal}
                aria-label="Preview clean video"
                className="inline-flex h-9 items-center gap-1 rounded-[10px] border border-[#334155] bg-[#161622] px-2.5 text-[11.5px] font-semibold text-slate-100 hover:bg-[#202030] cursor-pointer"
              >
                <Play className="h-3 w-3" aria-hidden="true" />
                <span>View</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
