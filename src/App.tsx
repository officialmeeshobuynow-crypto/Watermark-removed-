import { useCallback, useEffect, useRef, useState } from 'react';
import { DropZoneView } from './components/DropZoneView';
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

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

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
  const [previewMode, setPreviewMode] = useState<PreviewMode>('clean');
  const [showBoxes, setShowBoxes] = useState(true);

  const [exportFps, setExportFps] = useState(30);
  const [qualityPreset, setQualityPreset] = useState<QualityPreset>('native-max');
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('auto');
  const [exportProgress, setExportProgress] = useState<ExportProgress>(IDLE_PROGRESS);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);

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

        if (initialRegion) {
          const id = `mask-${Date.now()}`;
          setRegions([{ ...initialRegion, id }]);
          setSelectedRegionId(id);
        } else {
          setRegions([]);
          setSelectedRegionId(null);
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
    if (file) {
      void loadVideoFile(file);
    }
    e.target.value = '';
  };

  const handleCreateRegion = useCallback(
    (partial: Omit<WatermarkRegion, 'id' | 'label'>) => {
      const id = `mask-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      setRegions((prev) => {
        const nextNum = prev.length + 1;
        const created = clampRegion({
          ...partial,
          id,
          label: `Mask ${nextNum}`,
        });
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
      if (selectedRegionId === id) {
        setSelectedRegionId(null);
      }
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
    if (metadata) {
      document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth' });
    } else {
      document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const selectedRegion = regions.find((r) => r.id === selectedRegionId) ?? null;

  return (
    <div
      className="min-h-screen flex flex-col bg-zinc-950 text-zinc-100"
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
        onSelectFileClick={() => fileInputRef.current?.click()}
        onReturnToStudio={handleReturnToStudio}
      />

      <main className="flex-1 flex flex-col">
        {!metadata || !objectUrl ? (
          <DropZoneView
            onFileSelected={(file) => void loadVideoFile(file)}
            onSelectFileClick={() => fileInputRef.current?.click()}
            onLoadSampleClick={() => void handleLoadSample()}
            isLoading={isLoadingFile}
            isGeneratingSample={isGeneratingSample}
            errorMessage={loadError}
          />
        ) : (
          <section
            id="workspace"
            aria-label="Video Watermark Editor"
            className="mx-auto flex w-full max-w-[1440px] flex-1 lg:min-h-[calc(100vh-61px)] flex-col lg:flex-row border-b border-zinc-800"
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

        <StudioReferenceStrip />
      </main>

      <footer className="border-t border-zinc-900 bg-zinc-950 px-6 py-4">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 text-xs text-zinc-500">
          <span>ClearFrame — Local Browser Video Processing</span>
          <span>No files uploaded · All rendering executes offline on your device</span>
        </div>
      </footer>

      {showPreviewModal && exportResult && (
        <ExportPreviewModal
          result={exportResult}
          onClose={() => setShowPreviewModal(false)}
        />
      )}
    </div>
  );
}
