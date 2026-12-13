export type RemovalMode = 'smart-inpaint' | 'patch-clone' | 'soft-blur';

export type ActiveTool = 'mask' | 'eraser';

export type QualityPreset = 'native-max' | 'high';

export type OutputFormat = 'auto' | 'mp4' | 'webm';

export interface EraserPoint {
  /** Normalized horizontal coordinate [0..1] */
  x: number;
  /** Normalized vertical coordinate [0..1] */
  y: number;
}

export interface EraserStroke {
  id: string;
  points: EraserPoint[];
  /** Brush radius in source video pixels */
  radiusPx: number;
  /** true adds to eraser mask; false restores (un-paints) */
  erase: boolean;
}

export interface WatermarkRegion {
  id: string;
  label: string;
  /** Normalized horizontal origin [0..1] */
  x: number;
  /** Normalized vertical origin [0..1] */
  y: number;
  /** Normalized width [0..1] */
  width: number;
  /** Normalized height [0..1] */
  height: number;
  /** Whether the region applies across the entire video duration */
  useFullDuration: boolean;
  /** Start time in seconds when useFullDuration is false */
  startTime: number;
  /** End time in seconds when useFullDuration is false */
  endTime: number;
  mode: RemovalMode;
  /** Edge feather radius in source pixels (0..24) */
  feather: number;
  /** Normalized X offset for patch-clone sampling */
  patchOffsetX: number;
  /** Normalized Y offset for patch-clone sampling */
  patchOffsetY: number;
}

export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface VideoMetadata {
  name: string;
  sizeBytes: number;
  mimeType: string;
  width: number;
  height: number;
  duration: number;
  fps: number;
  hasAudio: boolean;
}

export type ExportPhase =
  | 'idle'
  | 'preparing'
  | 'processing'
  | 'finalizing'
  | 'complete'
  | 'error'
  | 'cancelled';

export interface ExportProgress {
  phase: ExportPhase;
  currentFrame: number;
  totalFrames: number;
  percent: number;
  elapsedMs: number;
  estimatedRemainingMs: number;
  errorMessage?: string;
}

export interface ExportResult {
  blob: Blob;
  url: string;
  filename: string;
  mimeType: string;
  container: 'mp4' | 'webm';
  codec: string;
  width: number;
  height: number;
  fps: number;
  duration: number;
  sizeBytes: number;
  elapsedMs: number;
  audioPreserved: boolean;
}
