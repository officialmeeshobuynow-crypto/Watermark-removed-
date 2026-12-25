import { useCallback, useEffect, useRef, useState } from 'react';
import { Film, FolderOpen, LayoutGrid, Settings as SettingsIcon, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { DropZoneView, type RecentExportItem } from './components/DropZoneView';
import { ExportPreviewModal } from './components/ExportPreviewModal';
import { InspectorPanel } from './components/InspectorPanel';
import { StudioReferenceStrip } from './components/StudioReferenceStrip';
import { TimelineBar } from './components/TimelineBar';
import { TopBar } from './components/TopBar';
import { VideoCanvasEditor, type PreviewMode } from './components/VideoCanvasEditor';
import type {
  ActiveTool,
  EraserStroke,
  ExportProgress,
  ExportResult,
  OutputFormat,
  QualityPreset,
  VideoMetadata,
  WatermarkRegion,
} from './types/watermark';
import { formatBytes, formatDuration } from './utils/format';
import { clamp, clampRegion } from './utils/inpaint';
import { generateSampleVideoFile, SAMPLE_CLIP_WATERMARK_REGION } from './utils/sampleVideo';
import { exportProcessedVideo, inspectVideoFile } from './utils/videoExport';

const IDLE_PROGRESS: ExportProgress = {
  phase: 'idle',
  currentFrame: 0,
  totalFrames: 0,
  percent: 0,
  elapsedMs: 0,
  estimatedRemainingMs: 0,
};

const STORAGE_KEY = 'clearframe_recent_exports_v2';
type HomeTab = 'studio' | 'library' | 'settings';

function loadRecentExports(): RecentExportItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [homeTab, setHomeTab] = useState<HomeTab>('studio');
  const [recentExports, setRecentExports] = useState<RecentExportItem[]>(loadRecentExports);

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);

  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [isGeneratingSample, setIsGeneratingSample] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [regions, setRegions] = useState<WatermarkRegion[]>([]);
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);
  const [eraserStrokes, setEraserStrokes] = useState<EraserStroke[]>([]);
  const [activeTool, setActiveTool] = useState<ActiveTool>('mask');
  const [eraserRadiusPx, setEraserRadiusPx] = useState<number>(14);
  const [eraserEraseMode, setEraserEraseMode] = useState<boolean>(true);
  const [zoom, setZoom] = useState<number>(1);

  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [previewMode, setPreviewMode] = useState<PreviewMode>('split');
  const [showBoxes, setShowBoxes] = useState(true);

  const [exportFps, setExportFps] = useState(30);
  const [qualityPreset, setQualityPreset] = useState<QualityPreset>('native-max');
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('auto');
  const [exportProgress, setExportProgress] = useState<ExportProgress>(IDLE_PROGRESS);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(recentExports.slice(0, 20)));
    } catch {
      // Ignore storage quota errors
    }
  }, [recentExports]);

  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  useEffect(() => {
    return () => {
      if (exportResult?.url) URL.revokeObjectURL(exportResult.url);
    };
  }, [exportResult]);

  const loadVideoFile = useCallback(
    async (file: File, initialRegion?: Omit<WatermarkRegion, 'id'>) => {
      if (!file.type.startsWith('video/') && !/\.(mp4|mov|webm|mkv|avi|m4v)$/i.test(file.name)) {
        setLoadError('Please select a valid video file (MP4, MOV, WebM, or MKV).');
        return;
      }

      setLoadError(null);
      setIsLoadingFile(true);
      setIsPlaying(false);

      try {
        const inspected = await inspectVideoFile(file);
        setSourceFile(file);
        setObjectUrl(inspected.objectUrl);
        setMetadata(inspected.metadata);
        setExportFps(inspected.metadata.fps);
        setCurrentTime(0);
        setZoom(1);
        setEraserStrokes([]);
        setExportProgress(IDLE_PROGRESS);
        setExportResult(null);
        setShowPreviewModal(false);
        setHomeTab('studio');

        if (initialRegion) {
          const id = `mask-${Date.now()}`;
          setRegions([{ ...initialRegion, id }]);
          setSelectedRegionId(id);
          setPreviewMode('split');
        } else {
          setRegions([]);
          setSelectedRegionId(null);
          setPreviewMode('clean');
        }
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Unable to open that video file.');
      } finally {
        setIsLoadingFile(false);
      }
    },
    []
  );

  const handleLoadSample = useCallback(async () => {
    setLoadError(null);
    setIsGeneratingSample(true);
    try {
      const sampleFile = await generateSampleVideoFile();
      await loadVideoFile(sampleFile, SAMPLE_CLIP_WATERMARK_REGION);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not create sample video.');
    } finally {
      setIsGeneratingSample(false);
    }
  }, [loadVideoFile]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && !sourceFile) {
      void handleLoadSample();
    }
  }, []);

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void loadVideoFile(file);
    e.target.value = '';
  };

  const handleCreateRegion = useCallback(
    (partial: Omit<WatermarkRegion, 'id' | 'label'>) => {
      const id = `mask-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      setRegions((prev) => {
        const nextNum = prev.length + 1;
        const created = clampRegion({ ...partial, id, label: `Mask ${nextNum}` });
        return [...prev, created];
      });
      setSelectedRegionId(id);
    },
    []
  );

  const handleAddDefaultRegion = useCallback(() => {
    if (!metadata) return;
    handleCreateRegion({
      x: 0.72,
      y: 0.82,
      width: 0.22,
      height: 0.1,
      useFullDuration: true,
      startTime: 0,
      endTime: metadata.duration,
      mode: 'smart-inpaint',
      feather: 6,
      patchOffsetX: 0,
      patchOffsetY: -0.14,
    });
  }, [handleCreateRegion, metadata]);

  const handleUpdateRegion = useCallback((id: string, patch: Partial<WatermarkRegion>) => {
    setRegions((prev) =>
      prev.map((r) => (r.id === id ? clampRegion({ ...r, ...patch }) : r))
    );
  }, []);

  const handleDeleteRegion = useCallback(
    (id: string) => {
      setRegions((prev) => prev.filter((r) => r.id !== id));
      if (selectedRegionId === id) setSelectedRegionId(null);
    },
    [selectedRegionId]
  );

  const handleAddEraserStroke = useCallback((stroke: Omit<EraserStroke, 'id'>) => {
    const id = `stroke-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    setEraserStrokes((prev) => [...prev, { ...stroke, id }]);
  }, []);

  const handleUndoEraserStroke = useCallback(() => {
    setEraserStrokes((prev) => prev.slice(0, -1));
  }, []);

  const handleClearEraserStrokes = useCallback(() => {
    setEraserStrokes([]);
  }, []);

  const handleTogglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || video.ended) {
      if (video.ended) video.currentTime = 0;
      void video.play();
      setIsPlaying(true);
    } else {
      video.pause();
      setIsPlaying(false);
    }
  }, []);

  const handleSeek = useCallback(
    (timeSec: number) => {
      const video = videoRef.current;
      if (!video || !metadata) return;
      const clamped = clamp(timeSec, 0, Math.max(0, metadata.duration - 0.001));
      video.currentTime = clamped;
      setCurrentTime(clamped);
    },
    [metadata]
  );

  const handleStepFrame = useCallback(
    (delta: -1 | 1) => {
      const video = videoRef.current;
      if (!video || !metadata) return;
      if (!video.paused) {
        video.pause();
        setIsPlaying(false);
      }
      const step = 1 / Math.max(15, exportFps);
      handleSeek(video.currentTime + delta * step);
    },
    [exportFps, handleSeek, metadata]
  );

  useEffect(() => {
    if (!metadata) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && activeTool === 'eraser') {
        e.preventDefault();
        handleUndoEraserStroke();
      } else if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handleStepFrame(-1);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleStepFrame(1);
      } else if ((e.code === 'Delete' || e.code === 'Backspace') && selectedRegionId && activeTool === 'mask') {
        e.preventDefault();
        handleDeleteRegion(selectedRegionId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTool, handleDeleteRegion, handleStepFrame, handleTogglePlay, handleUndoEraserStroke, metadata, selectedRegionId]);

  const handleStartExport = async () => {
    if (!sourceFile || !objectUrl || !metadata || (regions.length === 0 && eraserStrokes.length === 0)) return;
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
      setIsPlaying(false);
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setExportResult(null);
    try {
      const result = await exportProcessedVideo({
        file: sourceFile,
        objectUrl,
        metadata,
        regions,
        eraserStrokes,
        fps: exportFps,
        qualityPreset,
        outputFormat,
        signal: controller.signal,
        onProgress: setExportProgress,
      });
      setExportResult(result);
      setShowPreviewModal(true);

      setRecentExports((prev) => [
        {
          id: `exp-${Date.now()}`,
          filename: result.filename,
          width: result.width,
          height: result.height,
          durationSec: metadata.duration,
          sizeBytes: result.sizeBytes,
          container: result.container,
          createdAt: Date.now(),
        },
        ...prev,
      ].slice(0, 20));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setExportProgress({ ...IDLE_PROGRESS, phase: 'cancelled' });
      } else {
        setExportProgress({
          ...IDLE_PROGRESS,
          phase: 'error',
          errorMessage: err instanceof Error ? err.message : 'Failed to export video.',
        });
      }
    }
  };

  const handleCancelExport = () => {
    abortControllerRef.current?.abort();
  };

  const handleReturnToStudio = () => {
    setHomeTab('studio');
    if (metadata) {
      document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleEditAnother = () => {
    setSourceFile(null);
    setObjectUrl(null);
    setMetadata(null);
    setRegions([]);
    setSelectedRegionId(null);
    setEraserStrokes([]);
    setExportProgress(IDLE_PROGRESS);
    setExportResult(null);
    setShowPreviewModal(false);
    setHomeTab('studio');
  };

  const isExporting =
    exportProgress.phase === 'preparing' ||
    exportProgress.phase === 'processing' ||
    exportProgress.phase === 'finalizing';
  const hasEdits = regions.length > 0 || eraserStrokes.length > 0;
  const selectedRegion = regions.find((r) => r.id === selectedRegionId) ?? null;

  return (
    <div
      className="cf-ambient-bg min-h-screen flex flex-col text-slate-100"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        if (!metadata) return;
        e.preventDefault();
        const file = e.dataTransfer.files?.[0];
        if (file) void loadVideoFile(file);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        onChange={handleFileInputChange}
        className="sr-only"
        aria-label="Choose video file"
      />

      <TopBar
        hasVideo={Boolean(metadata)}
        metadata={metadata}
        canExport={hasEdits}
        isExporting={isExporting}
        onSelectFileClick={() => fileInputRef.current?.click()}
        onReturnToStudio={handleReturnToStudio}
        onOpenSettings={() => setHomeTab('settings')}
        onQuickExport={() => void handleStartExport()}
      />

      <main className="flex-1 flex flex-col">
        {!metadata || !objectUrl ? (
          <>
            {homeTab === 'studio' && (
              <DropZoneView
                onFileSelected={(file) => void loadVideoFile(file)}
                onSelectFileClick={() => fileInputRef.current?.click()}
                onLoadSampleClick={() => void handleLoadSample()}
                onViewLibrary={() => setHomeTab('library')}
                recentExports={recentExports}
                isLoading={isLoadingFile}
                isGeneratingSample={isGeneratingSample}
                errorMessage={loadError}
              />
            )}

            {homeTab === 'library' && (
              <section className="mx-auto w-full max-w-xl px-4 pt-6 pb-28 sm:px-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-slate-50">Cleaned Library</h1>
                    <p className="text-xs text-slate-400">Saved locally in Movies/ClearFrame</p>
                  </div>
                  {recentExports.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setRecentExports([])}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#2A2A3E] bg-[#161622] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>

                {recentExports.length === 0 ? (
                  <div className="rounded-[20px] border border-dashed border-[#2A2A40] bg-[#12121B] px-5 py-12 text-center space-y-3">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#2A2A3E] bg-[#191926] text-slate-400">
                      <FolderOpen className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="font-display text-sm font-semibold text-slate-100">
                      No exported videos yet
                    </div>
                    <p className="text-xs text-slate-400">
                      Clean a video in Studio and it will show up here automatically.
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="cf-cta-primary inline-flex items-center rounded-xl px-4 py-2.5 font-display text-xs font-semibold text-white cursor-pointer"
                    >
                      Import First Video
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {recentExports.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-[16px] border border-[#252538] bg-[#12121B] px-4 py-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            <Film className="h-4 w-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-slate-100">
                              {item.filename}
                            </div>
                            <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                              {item.width}×{item.height} · {formatDuration(item.durationSec)} · {formatBytes(item.sizeBytes)}
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-md bg-[#064E3B]/80 px-2 py-0.5 font-mono text-[9px] font-bold text-emerald-300">
                          {item.container.toUpperCase()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {homeTab === 'settings' && (
              <section className="mx-auto w-full max-w-xl px-4 pt-6 pb-28 sm:px-6 space-y-4">
                <div>
                  <h1 className="font-display text-2xl font-bold text-slate-50">Studio Settings</h1>
                  <p className="text-xs text-slate-400">ClearFrame v2.0.0 · Dark Studio Edition</p>
                </div>

                <div className="rounded-[20px] border border-[#252538] bg-[#12121B] p-4 space-y-4">
                  <div>
                    <div className="font-mono text-[9.5px] font-bold tracking-[0.08em] text-slate-500 mb-2">
                      DEFAULT QUALITY
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#252538] bg-[#161624] p-1">
                      {(['native-max', 'high'] as QualityPreset[]).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setQualityPreset(p)}
                          className={`rounded-lg py-2 text-xs font-bold cursor-pointer ${
                            qualityPreset === p ? 'bg-blue-600 text-white' : 'text-slate-400'
                          }`}
                        >
                          {p === 'native-max' ? 'Native Max' : 'High Quality'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="font-mono text-[9.5px] font-bold tracking-[0.08em] text-slate-500 mb-2">
                      DEFAULT CONTAINER
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#252538] bg-[#161624] p-1">
                      {(['auto', 'mp4', 'webm'] as OutputFormat[]).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setOutputFormat(f)}
                          className={`rounded-lg py-2 text-xs font-bold uppercase cursor-pointer ${
                            outputFormat === f ? 'bg-blue-600 text-white' : 'text-slate-400'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-[20px] border border-emerald-500/30 bg-[#064E3B]/20 p-4">
                  <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-400 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="font-display text-sm font-semibold text-emerald-300">
                      100% On-Device Privacy
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">
                      All frame rendering, watermark inpainting, and audio preservation run locally inside ClearFrame. Zero videos are ever uploaded.
                    </p>
                  </div>
                </div>
              </section>
            )}

            {/* Floating Bottom Pill Navigation (Mobile/App feel) */}
            <nav
              aria-label="App navigation"
              className="fixed bottom-4 left-1/2 z-30 w-[calc(100%-32px)] max-w-[360px] -translate-x-1/2 lg:hidden"
            >
              <div className="flex items-center justify-between rounded-[22px] border border-[#2D2D42] bg-[#14141F]/95 px-2.5 py-2 shadow-[0_12px_36px_rgba(0,0,0,0.65)] backdrop-blur-xl">
                {(
                  [
                    { id: 'studio', label: 'Studio', icon: Sparkles },
                    { id: 'library', label: 'Library', icon: LayoutGrid },
                    { id: 'settings', label: 'Settings', icon: SettingsIcon },
                  ] as Array<{ id: HomeTab; label: string; icon: typeof Sparkles }>
                ).map(({ id, label, icon: Icon }) => {
                  const active = homeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setHomeTab(id)}
                      className={`flex items-center gap-1.5 rounded-[15px] px-4 py-2 text-xs transition-all cursor-pointer ${
                        active
                          ? 'border border-blue-400/45 bg-blue-500/20 font-bold text-slate-50'
                          : 'border border-transparent font-medium text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      <Icon className={`h-3.5 w-3.5 ${active ? 'text-blue-400' : ''}`} aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </nav>
          </>
        ) : (
          <section
            id="workspace"
            aria-label="Video Watermark Editor"
            className="mx-auto flex w-full max-w-[1440px] flex-1 lg:min-h-[calc(100vh-61px)] flex-col lg:flex-row"
          >
            <div className="flex flex-1 flex-col min-w-0">
              <VideoCanvasEditor
                videoRef={videoRef}
                objectUrl={objectUrl}
                metadata={metadata}
                regions={regions}
                selectedRegionId={selectedRegionId}
                eraserStrokes={eraserStrokes}
                activeTool={activeTool}
                eraserRadiusPx={eraserRadiusPx}
                eraserEraseMode={eraserEraseMode}
                zoom={zoom}
                currentTime={currentTime}
                isPlaying={isPlaying}
                previewMode={previewMode}
                showBoxes={showBoxes}
                onActiveToolChange={setActiveTool}
                onZoomChange={setZoom}
                onPreviewModeChange={setPreviewMode}
                onShowBoxesChange={setShowBoxes}
                onSelectRegion={setSelectedRegionId}
                onCreateRegion={handleCreateRegion}
                onUpdateRegion={handleUpdateRegion}
                onAddEraserStroke={handleAddEraserStroke}
                onTimeUpdate={setCurrentTime}
                onEnded={() => setIsPlaying(false)}
              />

              <TimelineBar
                currentTime={currentTime}
                duration={metadata.duration}
                fps={exportFps}
                isPlaying={isPlaying}
                selectedRegion={selectedRegion}
                onTogglePlay={handleTogglePlay}
                onSeek={handleSeek}
                onStepFrame={handleStepFrame}
              />
            </div>

            <InspectorPanel
              metadata={metadata}
              regions={regions}
              selectedRegion={selectedRegion}
              eraserStrokes={eraserStrokes}
              activeTool={activeTool}
              eraserRadiusPx={eraserRadiusPx}
              eraserEraseMode={eraserEraseMode}
              zoom={zoom}
              currentTime={currentTime}
              exportFps={exportFps}
              qualityPreset={qualityPreset}
              outputFormat={outputFormat}
              exportProgress={exportProgress}
              exportResult={exportResult}
              onActiveToolChange={setActiveTool}
              onEraserRadiusChange={setEraserRadiusPx}
              onEraserEraseModeChange={setEraserEraseMode}
              onUndoEraserStroke={handleUndoEraserStroke}
              onClearEraserStrokes={handleClearEraserStrokes}
              onZoomChange={setZoom}
              onSelectRegion={(id) => setSelectedRegionId(id)}
              onAddDefaultRegion={handleAddDefaultRegion}
              onUpdateRegion={handleUpdateRegion}
              onDeleteRegion={handleDeleteRegion}
              onExportFpsChange={setExportFps}
              onQualityPresetChange={setQualityPreset}
              onOutputFormatChange={setOutputFormat}
              onStartExport={() => void handleStartExport()}
              onCancelExport={handleCancelExport}
              onOpenPreviewModal={() => setShowPreviewModal(true)}
            />
          </section>
        )}

        <div className="hidden lg:block">
          <StudioReferenceStrip />
        </div>
      </main>

      <footer className="hidden lg:block border-t border-[#1E1E2E] bg-[#09090F] px-6 py-4">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>ClearFrame v2.0 — Dark Studio Offline Video Processing</span>
          <span>No files uploaded · All rendering executes locally on your device</span>
        </div>
      </footer>

      {showPreviewModal && exportResult && (
        <ExportPreviewModal
          result={exportResult}
          onClose={() => setShowPreviewModal(false)}
          onEditAnother={handleEditAnother}
        />
      )}
    </div>
  );
}
