import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react';
import { Eraser, Eye, EyeOff, Hand, RotateCcw, Square, ZoomIn, ZoomOut } from 'lucide-react';
import type { ActiveTool, EraserPoint, EraserStroke, VideoMetadata, WatermarkRegion } from '../types/watermark';
import { clamp, clampRegion, isRegionActiveAtTime } from '../utils/inpaint';
import { applyWatermarkEditsToContext, compileEraserMask } from '../utils/videoExport';

export type PreviewMode = 'clean' | 'split' | 'original';

interface VideoCanvasEditorProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  objectUrl: string;
  metadata: VideoMetadata;
  regions: WatermarkRegion[];
  selectedRegionId: string | null;
  eraserStrokes: EraserStroke[];
  activeTool: ActiveTool;
  eraserRadiusPx: number;
  eraserEraseMode: boolean;
  zoom: number;
  currentTime: number;
  isPlaying: boolean;
  previewMode: PreviewMode;
  showBoxes: boolean;
  onActiveToolChange: (tool: ActiveTool) => void;
  onZoomChange: (zoom: number) => void;
  onPreviewModeChange: (mode: PreviewMode) => void;
  onShowBoxesChange: (show: boolean) => void;
  onSelectRegion: (id: string | null) => void;
  onCreateRegion: (region: Omit<WatermarkRegion, 'id' | 'label'>) => void;
  onUpdateRegion: (id: string, patch: Partial<WatermarkRegion>) => void;
  onAddEraserStroke: (stroke: Omit<EraserStroke, 'id'>) => void;
  onTimeUpdate: (timeSec: number) => void;
  onEnded: () => void;
}

type DragState =
  | { kind: 'none' }
  | { kind: 'draw'; startX: number; startY: number; curX: number; curY: number }
  | { kind: 'erase'; points: EraserPoint[] }
  | { kind: 'pan'; startClientX: number; startClientY: number; origScrollLeft: number; origScrollTop: number }
  | { kind: 'move'; regionId: string; startX: number; startY: number; origX: number; origY: number }
  | {
      kind: 'resize';
      regionId: string;
      handle: 'nw' | 'ne' | 'sw' | 'se';
      startX: number;
      startY: number;
      orig: { x: number; y: number; width: number; height: number };
    }
  | { kind: 'split' };

export function VideoCanvasEditor({
  videoRef,
  objectUrl,
  metadata,
  regions,
  selectedRegionId,
  eraserStrokes,
  activeTool,
  eraserRadiusPx,
  eraserEraseMode,
  zoom,
  currentTime,
  isPlaying,
  previewMode,
  showBoxes,
  onActiveToolChange,
  onZoomChange,
  onPreviewModeChange,
  onShowBoxesChange,
  onSelectRegion,
  onCreateRegion,
  onUpdateRegion,
  onAddEraserStroke,
  onTimeUpdate,
  onEnded,
}: VideoCanvasEditorProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const brushRingRef = useRef<HTMLDivElement | null>(null);
  const prevZoomRef = useRef<number>(zoom);
  const pendingAnchorRef = useRef<{ normX: number; normY: number; viewOffsetX: number; viewOffsetY: number } | null>(null);
  const hasPaintedRef = useRef(false);
  const rafDrawRef = useRef<number | null>(null);
  const lastTimePushRef = useRef<number>(-1);

  const [dragState, setDragState] = useState<DragState>({ kind: 'none' });
  const [splitPos, setSplitPos] = useState<number>(0.5);
  const [isPanTool, setIsPanTool] = useState(false);
  const [hasCanvasFrame, setHasCanvasFrame] = useState(false);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({ width: 880, height: 520 });

  useEffect(() => {
    hasPaintedRef.current = false;
    setHasCanvasFrame(false);
  }, [objectUrl]);

  useEffect(() => {
    return () => {
      if (rafDrawRef.current !== null) {
        cancelAnimationFrame(rafDrawRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (zoom <= 1) {
      setIsPanTool(false);
      if (stageRef.current) {
        stageRef.current.scrollLeft = 0;
        stageRef.current.scrollTop = 0;
      }
    }
  }, [zoom]);

  const compiledEraser = useMemo(() => {
    if (dragState.kind === 'erase' && dragState.points.length > 0) {
      const liveStroke: EraserStroke = {
        id: 'live',
        points: dragState.points,
        radiusPx: eraserRadiusPx,
        erase: eraserEraseMode,
      };
      return compileEraserMask([...eraserStrokes, liveStroke], metadata.width, metadata.height);
    }
    return compileEraserMask(eraserStrokes, metadata.width, metadata.height);
  }, [dragState, eraserEraseMode, eraserRadiusPx, eraserStrokes, metadata.height, metadata.width]);

  const renderDepsRef = useRef({ regions, compiledEraser, previewMode, splitPos, currentTime });
  renderDepsRef.current = { regions, compiledEraser, previewMode, splitPos, currentTime };

  const drawCurrentFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) return;

    const w = metadata.width;
    const h = metadata.height;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const { regions: activeRegions, compiledEraser: eraser, previewMode: mode, splitPos: split } =
      renderDepsRef.current;
    const t = video.currentTime;

    if (mode === 'original' || (activeRegions.length === 0 && !eraser)) {
      ctx.drawImage(video, 0, 0, w, h);
    } else if (mode === 'clean') {
      ctx.drawImage(video, 0, 0, w, h);
      applyWatermarkEditsToContext(ctx, w, h, activeRegions, eraser, t);
    } else {
      if (!offscreenRef.current) {
        offscreenRef.current = document.createElement('canvas');
      }
      const off = offscreenRef.current;
      if (off.width !== w || off.height !== h) {
        off.width = w;
        off.height = h;
      }
      const offCtx = off.getContext('2d', { willReadFrequently: true });
      if (!offCtx) return;

      offCtx.drawImage(video, 0, 0, w, h);
      applyWatermarkEditsToContext(offCtx, w, h, activeRegions, eraser, t);

      const splitPx = Math.round(clamp(split, 0.05, 0.95) * w);
      ctx.drawImage(video, 0, 0, w, h);
      ctx.drawImage(off, splitPx, 0, w - splitPx, h, splitPx, 0, w - splitPx, h);
    }

    if (!hasPaintedRef.current) {
      hasPaintedRef.current = true;
      setHasCanvasFrame(true);
    }
  };

  const scheduleDraw = () => {
    if (rafDrawRef.current !== null) return;
    rafDrawRef.current = requestAnimationFrame(() => {
      rafDrawRef.current = null;
      drawCurrentFrame();
    });
  };

  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const video = videoRef.current;
      if (video && !video.paused && !video.ended) {
        if (Math.abs(video.currentTime - lastTimePushRef.current) >= 0.04) {
          lastTimePushRef.current = video.currentTime;
          onTimeUpdate(video.currentTime);
        }
        drawCurrentFrame();
        rafId = requestAnimationFrame(tick);
      }
    };
    if (isPlaying) {
      lastTimePushRef.current = -1;
      rafId = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  useEffect(() => {
    if (isPlaying) {
      // During playback, tick() drives frames continuously; redraw immediately if edits changed
      drawCurrentFrame();
      return;
    }

    scheduleDraw();

    if (hasPaintedRef.current) {
      return;
    }

    const video = videoRef.current as (HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: () => void) => number;
      cancelVideoFrameCallback?: (id: number) => void;
    }) | null;

    let rvfcId: number | null = null;
    if (video?.requestVideoFrameCallback) {
      rvfcId = video.requestVideoFrameCallback(() => {
        scheduleDraw();
      });
    }
    const retryTimer = setTimeout(scheduleDraw, 140);
    return () => {
      if (rvfcId !== null && video?.cancelVideoFrameCallback) {
        video.cancelVideoFrameCallback(rvfcId);
      }
      clearTimeout(retryTimer);
    };
  }, [regions, compiledEraser, previewMode, splitPos, objectUrl, metadata.width, metadata.height, isPlaying]);

  useEffect(() => {
    if (!isPlaying) {
      scheduleDraw();
    }
  }, [currentTime, isPlaying]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        setStageSize({ width: el.clientWidth, height: el.clientHeight });
      }
    };
    updateSize();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pad = 32;
  const availW = Math.max(260, stageSize.width - pad);
  const availH = Math.max(260, Math.min(stageSize.height - pad, 560));
  const aspect = metadata.width / Math.max(1, metadata.height);
  let fitW = availW;
  let fitH = fitW / aspect;
  if (fitH > availH) {
    fitH = availH;
    fitW = fitH * aspect;
  }
  const displayW = Math.max(120, Math.round(fitW * zoom));
  const displayH = Math.max(120, Math.round(fitH * zoom));

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const anchor = pendingAnchorRef.current;
    if (anchor) {
      pendingAnchorRef.current = null;
      const targetLeft = anchor.normX * displayW + 16 - anchor.viewOffsetX;
      const targetTop = anchor.normY * displayH + 16 - anchor.viewOffsetY;
      stage.scrollLeft = Math.max(0, targetLeft);
      stage.scrollTop = Math.max(0, targetTop);
      prevZoomRef.current = zoom;
      return;
    }

    if (prevZoomRef.current <= 1 && zoom > 1) {
      const targetRegion =
        regions.find((r) => r.id === selectedRegionId) ?? regions[0] ?? null;
      if (targetRegion) {
        const cx = (targetRegion.x + targetRegion.width * 0.5) * displayW;
        const cy = (targetRegion.y + targetRegion.height * 0.5) * displayH;
        stage.scrollLeft = Math.max(0, cx + 16 - stage.clientWidth * 0.5);
        stage.scrollTop = Math.max(0, cy + 16 - stage.clientHeight * 0.5);
      } else {
        stage.scrollLeft = Math.max(0, (displayW + 32 - stage.clientWidth) * 0.5);
        stage.scrollTop = Math.max(0, (displayH + 32 - stage.clientHeight) * 0.5);
      }
    }
    prevZoomRef.current = zoom;
  }, [displayH, displayW, regions, selectedRegionId, zoom]);

  const toNormCoords = (clientX: number, clientY: number) => {
    const el = overlayRef.current;
    if (!el) return { nx: 0, ny: 0 };
    const rect = el.getBoundingClientRect();
    const nx = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const ny = clamp((clientY - rect.top) / Math.max(1, rect.height), 0, 1);
    return { nx, ny };
  };

  const handleBackgroundPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    if (e.button === 1 || e.button === 2 || (e.button === 0 && (isPanTool || e.altKey))) {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragState({
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origScrollLeft: stage?.scrollLeft ?? 0,
        origScrollTop: stage?.scrollTop ?? 0,
      });
      return;
    }

    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { nx, ny } = toNormCoords(e.clientX, e.clientY);

    if (activeTool === 'eraser') {
      setDragState({ kind: 'erase', points: [{ x: nx, y: ny }] });
      return;
    }

    onSelectRegion(null);
    setDragState({ kind: 'draw', startX: nx, startY: ny, curX: nx, curY: ny });
  };

  const updateBrushRing = (nx: number, ny: number, visible: boolean) => {
    const ring = brushRingRef.current;
    if (!ring) return;
    if (!visible) {
      ring.style.opacity = '0';
      return;
    }
    ring.style.opacity = '1';
    ring.style.left = `${nx * 100}%`;
    ring.style.top = `${ny * 100}%`;
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const { nx, ny } = toNormCoords(e.clientX, e.clientY);
    updateBrushRing(nx, ny, activeTool === 'eraser' && !isPanTool);

    if (dragState.kind === 'none') return;

    if (dragState.kind === 'pan') {
      const stage = stageRef.current;
      if (stage) {
        const dx = e.clientX - dragState.startClientX;
        const dy = e.clientY - dragState.startClientY;
        stage.scrollLeft = Math.max(0, dragState.origScrollLeft - dx);
        stage.scrollTop = Math.max(0, dragState.origScrollTop - dy);
      }
      return;
    }

    if (dragState.kind === 'split') {
      setSplitPos(clamp(nx, 0.05, 0.95));
      return;
    }

    if (dragState.kind === 'erase') {
      const last = dragState.points[dragState.points.length - 1];
      if (!last || Math.hypot(nx - last.x, ny - last.y) > 0.0025) {
        setDragState({ ...dragState, points: [...dragState.points, { x: nx, y: ny }] });
      }
      return;
    }

    if (dragState.kind === 'draw') {
      setDragState({ ...dragState, curX: nx, curY: ny });
      return;
    }

    if (dragState.kind === 'move') {
      const dx = nx - dragState.startX;
      const dy = ny - dragState.startY;
      const target = regions.find((r) => r.id === dragState.regionId);
      if (!target) return;
      const next = clampRegion({
        ...target,
        x: dragState.origX + dx,
        y: dragState.origY + dy,
      });
      onUpdateRegion(target.id, { x: next.x, y: next.y });
      return;
    }

    if (dragState.kind === 'resize') {
      const target = regions.find((r) => r.id === dragState.regionId);
      if (!target) return;
      const dx = nx - dragState.startX;
      const dy = ny - dragState.startY;
      let { x, y, width, height } = dragState.orig;
      const minS = 0.02;

      if (dragState.handle.includes('e')) {
        width = clamp(dragState.orig.width + dx, minS, 1 - x);
      }
      if (dragState.handle.includes('s')) {
        height = clamp(dragState.orig.height + dy, minS, 1 - y);
      }
      if (dragState.handle.includes('w')) {
        const right = dragState.orig.x + dragState.orig.width;
        x = clamp(dragState.orig.x + dx, 0, right - minS);
        width = right - x;
      }
      if (dragState.handle.includes('n')) {
        const bottom = dragState.orig.y + dragState.orig.height;
        y = clamp(dragState.orig.y + dy, 0, bottom - minS);
        height = bottom - y;
      }

      onUpdateRegion(target.id, { x, y, width, height });
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragState.kind === 'draw') {
      const minX = Math.min(dragState.startX, dragState.curX);
      const minY = Math.min(dragState.startY, dragState.curY);
      const width = Math.abs(dragState.curX - dragState.startX);
      const height = Math.abs(dragState.curY - dragState.startY);
      if (width >= 0.02 && height >= 0.02) {
        onCreateRegion({
          x: minX,
          y: minY,
          width,
          height,
          useFullDuration: true,
          startTime: 0,
          endTime: metadata.duration,
          mode: 'smart-inpaint',
          feather: 6,
          patchOffsetX: 0,
          patchOffsetY: -0.14,
        });
      }
    } else if (dragState.kind === 'erase' && dragState.points.length > 0) {
      onAddEraserStroke({
        points: dragState.points,
        radiusPx: eraserRadiusPx,
        erase: eraserEraseMode,
      });
    }

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragState({ kind: 'none' });
  };

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || activeTool === 'eraser') {
      e.preventDefault();
      const stage = stageRef.current;
      if (stage) {
        const stageRect = stage.getBoundingClientRect();
        const { nx, ny } = toNormCoords(e.clientX, e.clientY);
        pendingAnchorRef.current = {
          normX: nx,
          normY: ny,
          viewOffsetX: e.clientX - stageRect.left,
          viewOffsetY: e.clientY - stageRect.top,
        };
      }
      const delta = e.deltaY < 0 ? 0.35 : -0.35;
      onZoomChange(clamp(Number((zoom + delta).toFixed(2)), 1, 5));
    }
  };

  const drawPreviewBox =
    dragState.kind === 'draw'
      ? {
          left: `${Math.min(dragState.startX, dragState.curX) * 100}%`,
          top: `${Math.min(dragState.startY, dragState.curY) * 100}%`,
          width: `${Math.abs(dragState.curX - dragState.startX) * 100}%`,
          height: `${Math.abs(dragState.curY - dragState.startY) * 100}%`,
        }
      : null;

  // Screen-space diameter of pencil eraser brush scaled to zoomed video display width
  const brushScreenDiameter = Math.max(
    6,
    (eraserRadiusPx / Math.max(1, metadata.width)) * displayW * 2
  );

  const cursorClass = isPanTool
    ? 'cursor-grab active:cursor-grabbing'
    : activeTool === 'eraser'
      ? 'cursor-none'
      : 'cursor-crosshair';

  return (
    <div className="flex flex-1 flex-col min-w-0 bg-[#09090F]">
      <div className="flex flex-col gap-2 px-3 pt-2.5 pb-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-4">
        {/* Preview Comparison Mode Segmented Pill */}
        <div
          role="tablist"
          aria-label="Preview comparison mode"
          className="grid grid-cols-3 gap-1 rounded-[12px] border border-[#262638] bg-[#13131E] p-1 sm:w-auto sm:inline-flex"
        >
          {(
            [
              { id: 'clean', label: 'Clean' },
              { id: 'split', label: 'Split Compare' },
              { id: 'original', label: 'Original' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={previewMode === tab.id}
              onClick={() => onPreviewModeChange(tab.id)}
              className={`rounded-[9px] px-2.5 py-1.5 text-[11px] font-bold transition-all whitespace-nowrap cursor-pointer ${
                previewMode === tab.id
                  ? 'bg-blue-600 text-white shadow-sm shadow-blue-900/50'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
          {/* Primary Tool Switcher */}
          <div
            role="group"
            aria-label="Watermark removal tool"
            className="flex items-center gap-0.5 rounded-[11px] border border-[#262638] bg-[#13131E] p-0.5"
          >
            <button
              type="button"
              onClick={() => onActiveToolChange('mask')}
              className={`inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTool === 'mask'
                  ? 'bg-slate-100 text-[#09090F]'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Square className="h-3 w-3" aria-hidden="true" />
              <span>Mask</span>
            </button>
            <button
              type="button"
              onClick={() => onActiveToolChange('eraser')}
              className={`inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTool === 'eraser'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Eraser className="h-3 w-3" aria-hidden="true" />
              <span>Eraser</span>
            </button>
          </div>

          {/* Zoom & Pan Controls */}
          <div className="flex items-center gap-0.5 rounded-[11px] border border-[#262638] bg-[#13131E] p-0.5">
            <button
              type="button"
              onClick={() => onZoomChange(clamp(Number((zoom - 0.5).toFixed(2)), 1, 5))}
              disabled={zoom <= 1}
              aria-label="Zoom out"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 hover:bg-[#1E1E2E] hover:text-white disabled:opacity-35 cursor-pointer"
            >
              <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onZoomChange(1)}
              aria-label="Reset zoom"
              className="px-1.5 py-1 font-mono text-[10.5px] font-semibold text-slate-200 hover:text-white tabular-nums cursor-pointer"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => onZoomChange(clamp(Number((zoom + 0.5).toFixed(2)), 1, 5))}
              disabled={zoom >= 5}
              aria-label="Zoom in"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 hover:bg-[#1E1E2E] hover:text-white disabled:opacity-35 cursor-pointer"
            >
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            {zoom > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => setIsPanTool((v) => !v)}
                  aria-pressed={isPanTool}
                  aria-label="Toggle pan tool"
                  className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                    isPanTool ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-[#1E1E2E]'
                  }`}
                >
                  <Hand className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onZoomChange(1)}
                  aria-label="Reset pan and zoom"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-[#1E1E2E] hover:text-white cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => onShowBoxesChange(!showBoxes)}
            aria-pressed={showBoxes}
            aria-label={showBoxes ? 'Hide mask boxes' : 'Show mask boxes'}
            className="inline-flex h-8 items-center gap-1 rounded-[11px] border border-[#262638] bg-[#13131E] px-2.5 text-[11px] font-medium text-slate-300 hover:bg-[#1E1E2E] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showBoxes ? (
              <Eye className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
            ) : (
              <EyeOff className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{showBoxes ? 'Boxes On' : 'Boxes Off'}</span>
          </button>
        </div>
      </div>

      <div className="relative flex flex-1 flex-col min-h-[300px] px-3 pb-2 sm:px-4">
        <div
          ref={stageRef}
          onWheel={handleWheel}
          onContextMenu={(e) => {
            if (zoom > 1) e.preventDefault();
          }}
          className="relative flex h-[48vh] sm:h-[56vh] min-h-[280px] max-h-[620px] w-full rounded-[20px] border border-slate-700/65 bg-[#07070C] p-3 overflow-auto shadow-2xl"
        >
          <div
            style={{
              width: `${displayW}px`,
              height: `${displayH}px`,
            }}
            className="relative m-auto shrink-0 overflow-hidden rounded-[12px] shadow-2xl ring-1 ring-white/10 bg-black"
          >
          <video
            ref={videoRef}
            src={objectUrl}
            playsInline
            preload="auto"
            onLoadedMetadata={scheduleDraw}
            onLoadedData={scheduleDraw}
            onCanPlay={scheduleDraw}
            onCanPlayThrough={scheduleDraw}
            onSeeked={scheduleDraw}
            onEnded={onEnded}
            className={`block h-full w-full object-contain ${
              hasCanvasFrame ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          />

          <canvas
            ref={canvasRef}
            data-testid="video-preview-canvas"
            width={metadata.width}
            height={metadata.height}
            className="pointer-events-none absolute inset-0 h-full w-full object-contain"
          />

          <div
            ref={overlayRef}
            data-testid="mask-overlay"
            onPointerDown={handleBackgroundPointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => updateBrushRing(0, 0, false)}
            className={`absolute inset-0 touch-none ${cursorClass}`}
          >
            {previewMode === 'split' && (
              <>
                <div className="pointer-events-none absolute top-2.5 left-2.5 rounded-[6px] bg-[#09090F]/80 px-2 py-0.5 font-mono text-[9.5px] font-bold tracking-[0.06em] text-slate-200 backdrop-blur-sm">
                  ORIGINAL
                </div>
                <div className="pointer-events-none absolute top-2.5 right-2.5 rounded-[6px] border border-emerald-400/55 bg-[#064E3B]/88 px-2 py-0.5 font-mono text-[9.5px] font-bold tracking-[0.06em] text-emerald-300 backdrop-blur-sm">
                  CLEANED ✓
                </div>
                <div
                  role="separator"
                  aria-label="Before and after split slider"
                  aria-orientation="vertical"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    overlayRef.current?.setPointerCapture(e.pointerId);
                    setDragState({ kind: 'split' });
                  }}
                  style={{ left: `${splitPos * 100}%` }}
                  className="absolute inset-y-0 z-20 w-7 -translate-x-1/2 cursor-ew-resize flex items-center justify-center"
                >
                  <div className="h-full w-[2px] bg-white/90 shadow-[0_0_8px_rgba(255,255,255,0.6)]" />
                  <div className="absolute h-8 w-8 rounded-full border-[1.5px] border-white/90 bg-slate-900/95 flex items-center justify-center text-[11px] font-mono text-white shadow-xl">
                    ↔
                  </div>
                </div>
              </>
            )}

            {showBoxes &&
              regions.map((region) => {
                const isSelected = region.id === selectedRegionId && activeTool === 'mask';
                const activeNow = isRegionActiveAtTime(region, currentTime);
                const pxW = Math.round(region.width * metadata.width);
                const pxH = Math.round(region.height * metadata.height);

                return (
                  <div
                    key={region.id}
                    data-testid={`mask-box-${region.id}`}
                    onPointerDown={(e) => {
                      if (activeTool === 'eraser' || isPanTool || e.altKey) return;
                      e.stopPropagation();
                      overlayRef.current?.setPointerCapture(e.pointerId);
                      const { nx, ny } = toNormCoords(e.clientX, e.clientY);
                      onSelectRegion(region.id);
                      setDragState({
                        kind: 'move',
                        regionId: region.id,
                        startX: nx,
                        startY: ny,
                        origX: region.x,
                        origY: region.y,
                      });
                    }}
                    style={{
                      left: `${region.x * 100}%`,
                      top: `${region.y * 100}%`,
                      width: `${region.width * 100}%`,
                      height: `${region.height * 100}%`,
                    }}
                    className={`absolute transition-opacity ${
                      activeTool === 'eraser' ? 'pointer-events-none opacity-40' : 'cursor-move'
                    } ${activeNow ? 'opacity-100' : 'opacity-45'} ${
                      isSelected
                        ? 'border-2 border-blue-400 bg-blue-500/12'
                        : 'border border-dashed border-zinc-200/80 bg-zinc-900/10 hover:border-blue-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none absolute rounded bg-zinc-950/90 px-1.5 py-0.5 font-mono text-[10px] text-zinc-200 tabular-nums whitespace-nowrap border border-zinc-800 ${
                        region.y < 0.08 ? 'top-1' : '-top-5'
                      } ${region.x + region.width * 0.5 > 0.55 ? 'right-0' : 'left-0'}`}
                    >
                      {region.label} · {pxW}×{pxH}
                    </span>

                    {isSelected &&
                      (['nw', 'ne', 'sw', 'se'] as const).map((handle) => {
                        const posClasses =
                          handle === 'nw'
                            ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                            : handle === 'ne'
                              ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                              : handle === 'sw'
                                ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                                : '-bottom-1.5 -right-1.5 cursor-nwse-resize';

                        return (
                          <div
                            key={handle}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              overlayRef.current?.setPointerCapture(e.pointerId);
                              const { nx, ny } = toNormCoords(e.clientX, e.clientY);
                              setDragState({
                                kind: 'resize',
                                regionId: region.id,
                                handle,
                                startX: nx,
                                startY: ny,
                                orig: {
                                  x: region.x,
                                  y: region.y,
                                  width: region.width,
                                  height: region.height,
                                },
                              });
                            }}
                            className={`absolute h-3 w-3 rounded-xs border border-blue-950 bg-blue-400 ${posClasses}`}
                          />
                        );
                      })}
                  </div>
                );
              })}

            {drawPreviewBox && (
              <div
                style={drawPreviewBox}
                className="pointer-events-none absolute border-2 border-dashed border-blue-400 bg-blue-500/15"
              />
            )}

            {/* Pencil Eraser Live Brush Ring (updated via DOM ref at 60fps without React re-renders) */}
            {activeTool === 'eraser' && !isPanTool && (
              <div
                ref={brushRingRef}
                aria-hidden="true"
                style={{
                  opacity: 0,
                  width: `${brushScreenDiameter}px`,
                  height: `${brushScreenDiameter}px`,
                }}
                className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 ${
                  eraserEraseMode
                    ? 'border-blue-400 bg-blue-400/15'
                    : 'border-emerald-400 bg-emerald-400/15'
                }`}
              />
            )}
          </div>
        </div>
        </div>

        {regions.length === 0 && eraserStrokes.length === 0 && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-lg border border-zinc-800 bg-zinc-950/90 px-3.5 py-1.5 text-xs text-zinc-300 whitespace-nowrap">
            {activeTool === 'eraser'
              ? zoom > 1
                ? 'Scroll or hold Alt/Right-Click to move around · Paint to erase watermark.'
                : 'Use Zoom 2.5× & Erase or scroll wheel to zoom in and erase with Pencil Eraser.'
              : 'Drag a box over the watermark, or switch to Pencil Eraser.'}
          </div>
        )}
      </div>
    </div>
  );
}
