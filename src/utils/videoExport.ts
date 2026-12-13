import { ALL_FORMATS, BlobSource, Input, VideoSampleSink } from 'mediabunny';
import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4ArrayBufferTarget } from 'mp4-muxer';
import { Muxer as WebmMuxer, ArrayBufferTarget as WebmArrayBufferTarget } from 'webm-muxer';
import type {
  EraserStroke,
  ExportProgress,
  ExportResult,
  OutputFormat,
  PixelRect,
  QualityPreset,
  VideoMetadata,
  WatermarkRegion,
} from '../types/watermark';
import { buildCleanFilename } from './format';
import {
  computeTargetBitrate,
  inpaintMaskedPixels,
  inpaintRegionBuffer,
  isRegionActiveAtTime,
  normalizedToPixelRect,
  rasterizeEraserSubMask,
} from './inpaint';

export interface CompiledEraserMask {
  /** Tightly cropped sub-mask covering `[bx, bx + bw) x [by, by + bh)` */
  subMask: Uint8Array;
  bx: number;
  by: number;
  bw: number;
  bh: number;
  boundsInSub: PixelRect;
}

export function compileEraserMask(
  strokes: EraserStroke[],
  width: number,
  height: number
): CompiledEraserMask | null {
  return rasterizeEraserSubMask(strokes, width, height, 12);
}

export function applyWatermarkEditsToContext(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  regions: WatermarkRegion[],
  eraserMask: CompiledEraserMask | null,
  currentTime: number
): void {
  if (width <= 0 || height <= 0) return;

  for (const region of regions) {
    if (!isRegionActiveAtTime(region, currentTime)) continue;
    const rect = normalizedToPixelRect(region, width, height);
    if (rect.width <= 0 || rect.height <= 0) continue;

    // Sample only the region + 14px clean perimeter so exterior pixels stay 100% untouched
    const pad = 14;
    const bx = Math.max(0, rect.x - pad);
    const by = Math.max(0, rect.y - pad);
    const right = Math.min(width, rect.x + rect.width + pad);
    const bottom = Math.min(height, rect.y + rect.height + pad);
    const bw = right - bx;
    const bh = bottom - by;

    if (bw <= 0 || bh <= 0) continue;

    const imageData = ctx.getImageData(bx, by, bw, bh);
    inpaintRegionBuffer(
      imageData.data,
      bw,
      bh,
      {
        x: rect.x - bx,
        y: rect.y - by,
        width: rect.width,
        height: rect.height,
      },
      {
        mode: region.mode,
        feather: region.feather,
        patchOffsetX: region.patchOffsetX,
        patchOffsetY: region.patchOffsetY,
      }
    );
    ctx.putImageData(imageData, bx, by);
  }

  if (eraserMask) {
    const { bx, by, bw, bh, subMask, boundsInSub } = eraserMask;
    const imageData = ctx.getImageData(bx, by, bw, bh);
    inpaintMaskedPixels(imageData.data, bw, bh, subMask, boundsInSub);
    ctx.putImageData(imageData, bx, by);
  }
}

async function decodeFileAudioBuffer(file: File): Promise<AudioBuffer | null> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  const ctx = new AudioCtx();
  try {
    const buf = await file.arrayBuffer();
    return await ctx.decodeAudioData(buf);
  } catch {
    return null;
  } finally {
    await ctx.close().catch(() => {});
  }
}

export async function inspectVideoFile(
  file: File
): Promise<{ metadata: VideoMetadata; objectUrl: string }> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  video.playsInline = true;
  video.src = objectUrl;

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      video.onloadeddata = null;
      video.oncanplay = null;
      video.onerror = null;
      if (err) reject(err);
      else resolve();
    };

    const timeout = setTimeout(() => {
      finish(new Error('Timed out while reading video metadata.'));
    }, 10000);

    video.onloadeddata = () => finish();
    video.oncanplay = () => finish();
    video.onerror = () => finish(new Error('Unsupported or unreadable video file.'));
  });

  const width = video.videoWidth || 1280;
  const height = video.videoHeight || 720;
  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
  video.removeAttribute('src');
  video.load();

  // Detect true FPS & audio fast via Mediabunny demuxer
  let detectedFps = 30;
  let hasAudio = false;

  try {
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const [vTrack, aTrack] = await Promise.all([
      input.getPrimaryVideoTrack(),
      input.getPrimaryAudioTrack(),
    ]);
    if (aTrack) hasAudio = true;
    if (vTrack) {
      const stats = await vTrack.computePacketStats(120);
      if (Number.isFinite(stats.averagePacketRate) && stats.averagePacketRate >= 10 && stats.averagePacketRate <= 120) {
        detectedFps = Math.round(stats.averagePacketRate);
      }
    }
    input.dispose();
  } catch {
    const vAny = video as HTMLVideoElement & {
      mozHasAudio?: boolean;
      audioTracks?: { length: number };
    };
    if (vAny.audioTracks && vAny.audioTracks.length > 0) {
      hasAudio = true;
    } else if (typeof vAny.mozHasAudio === 'boolean') {
      hasAudio = vAny.mozHasAudio;
    } else if (file.size < 120 * 1024 * 1024) {
      const decoded = await decodeFileAudioBuffer(file);
      hasAudio = decoded !== null && decoded.numberOfChannels > 0;
    }
  }

  return {
    objectUrl,
    metadata: {
      name: file.name,
      sizeBytes: file.size,
      mimeType: file.type || 'video/mp4',
      width,
      height,
      duration,
      fps: detectedFps,
      hasAudio,
    },
  };
}

async function seekVideoToTime(video: HTMLVideoElement, timeSec: number): Promise<void> {
  const target = Math.max(0, Math.min(timeSec, Math.max(0, video.duration - 0.001)));
  if (Math.abs(video.currentTime - target) < 0.0005 && video.readyState >= 2) {
    return;
  }

  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener('seeked', onSeeked);
      clearTimeout(timer);
      resolve();
    };
    const onSeeked = () => done();
    const timer = setTimeout(done, 1200);
    video.addEventListener('seeked', onSeeked, { once: true });
    video.currentTime = target;
  });
}

interface EncoderPlan {
  container: 'mp4' | 'webm';
  videoCodec: string;
  muxerVideoCodec: 'avc' | 'V_VP9' | 'V_VP8';
  hardwareAcceleration: HardwareAcceleration;
  audioCodec: string | null;
  muxerAudioCodec: 'aac' | 'A_OPUS' | null;
  mimeType: string;
}

async function detectEncoderSupport(
  codec: string,
  width: number,
  height: number,
  bitrate: number,
  fps: number
): Promise<HardwareAcceleration | null> {
  for (const hardwareAcceleration of ['prefer-hardware', 'no-preference'] as const) {
    try {
      const res = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        latencyMode: 'realtime',
        hardwareAcceleration,
      });
      if (res.supported) return hardwareAcceleration;
    } catch {
      // Try next mode
    }
  }
  return null;
}

async function selectWebCodecsPlan(
  width: number,
  height: number,
  fps: number,
  bitrate: number,
  preferredFormat: OutputFormat,
  audioSampleRate: number,
  audioChannels: number
): Promise<EncoderPlan | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }

  const canUseMp4 = preferredFormat !== 'webm' && width % 2 === 0 && height % 2 === 0;

  if (canUseMp4) {
    const avcCandidates = ['avc1.64002a', 'avc1.64001f', 'avc1.4d002a', 'avc1.42001f'];
    for (const videoCodec of avcCandidates) {
      const hardwareAcceleration = await detectEncoderSupport(
        videoCodec,
        width,
        height,
        bitrate,
        fps
      );
      if (hardwareAcceleration) {
        let audioCodec: string | null = null;
        let muxerAudioCodec: 'aac' | null = null;
        if (audioChannels > 0 && typeof AudioEncoder !== 'undefined') {
          try {
            const aRes = await AudioEncoder.isConfigSupported({
              codec: 'mp4a.40.2',
              sampleRate: audioSampleRate,
              numberOfChannels: audioChannels,
              bitrate: 192_000,
            });
            if (aRes.supported) {
              audioCodec = 'mp4a.40.2';
              muxerAudioCodec = 'aac';
            }
          } catch {
            // Audio AAC unavailable
          }
        }
        return {
          container: 'mp4',
          videoCodec,
          muxerVideoCodec: 'avc',
          hardwareAcceleration,
          audioCodec,
          muxerAudioCodec,
          mimeType: 'video/mp4',
        };
      }
    }
  }

  // Prefer VP8 or VP9 with realtime latencyMode for high-speed WebM encoding
  const webmCandidates: Array<{ codec: string; muxerCodec: 'V_VP8' | 'V_VP9' }> = [
    { codec: 'vp8', muxerCodec: 'V_VP8' },
    { codec: 'vp09.00.10.08', muxerCodec: 'V_VP9' },
  ];

  for (const cand of webmCandidates) {
    const hardwareAcceleration = await detectEncoderSupport(
      cand.codec,
      width,
      height,
      bitrate,
      fps
    );
    if (hardwareAcceleration) {
      let audioCodec: string | null = null;
      let muxerAudioCodec: 'A_OPUS' | null = null;
      if (audioChannels > 0 && typeof AudioEncoder !== 'undefined') {
        try {
          const aRes = await AudioEncoder.isConfigSupported({
            codec: 'opus',
            sampleRate: 48000,
            numberOfChannels: Math.min(2, audioChannels),
            bitrate: 192_000,
          });
          if (aRes.supported) {
            audioCodec = 'opus';
            muxerAudioCodec = 'A_OPUS';
          }
        } catch {
          // Skip audio if unavailable
        }
      }
      return {
        container: 'webm',
        videoCodec: cand.codec,
        muxerVideoCodec: cand.muxerCodec,
        hardwareAcceleration,
        audioCodec,
        muxerAudioCodec,
        mimeType: 'video/webm',
      };
    }
  }

  return null;
}

async function encodeAudioBufferChunks(
  audioBuffer: AudioBuffer,
  audioCodec: string,
  sampleRate: number,
  numberOfChannels: number,
  onChunk: (chunk: EncodedAudioChunk, meta?: EncodedAudioChunkMetadata) => void
): Promise<boolean> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return false;

  let sourceBuf = audioBuffer;
  const targetChannels = Math.min(2, numberOfChannels);
  if (audioBuffer.sampleRate !== sampleRate || audioBuffer.numberOfChannels !== targetChannels) {
    const offline = new OfflineAudioContext(
      targetChannels,
      Math.ceil(audioBuffer.duration * sampleRate),
      sampleRate
    );
    const srcNode = offline.createBufferSource();
    srcNode.buffer = audioBuffer;
    srcNode.connect(offline.destination);
    srcNode.start(0);
    sourceBuf = await offline.startRendering();
  }

  let encError: Error | null = null;
  const encoder = new AudioEncoder({
    output: (chunk, meta) => onChunk(chunk, meta),
    error: (err) => {
      encError = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure({
    codec: audioCodec,
    sampleRate,
    numberOfChannels: targetChannels,
    bitrate: 192_000,
  });

  const chunkFrames = 1024;
  const totalFrames = sourceBuf.length;

  for (let offset = 0; offset < totalFrames; offset += chunkFrames) {
    if (encError) {
      encoder.close();
      return false;
    }
    const frames = Math.min(chunkFrames, totalFrames - offset);
    const planar = new Float32Array(frames * targetChannels);
    for (let ch = 0; ch < targetChannels; ch++) {
      const chData = sourceBuf.getChannelData(Math.min(ch, sourceBuf.numberOfChannels - 1));
      planar.set(chData.subarray(offset, offset + frames), ch * frames);
    }

    const audioData = new AudioData({
      format: 'f32-planar',
      sampleRate,
      numberOfFrames: frames,
      numberOfChannels: targetChannels,
      timestamp: Math.round((offset / sampleRate) * 1_000_000),
      data: planar,
    });
    encoder.encode(audioData);
    audioData.close();

    if (encoder.encodeQueueSize > 16) {
      await new Promise((r) => setTimeout(r, 2));
    }
  }

  await encoder.flush();
  encoder.close();
  return !encError;
}

export interface ExportOptions {
  file: File;
  objectUrl: string;
  metadata: VideoMetadata;
  regions: WatermarkRegion[];
  eraserStrokes: EraserStroke[];
  fps: number;
  qualityPreset: QualityPreset;
  outputFormat: OutputFormat;
  signal: AbortSignal;
  onProgress: (progress: ExportProgress) => void;
}

export async function exportProcessedVideo(options: ExportOptions): Promise<ExportResult> {
  const {
    file,
    objectUrl,
    metadata,
    regions,
    eraserStrokes,
    fps,
    qualityPreset,
    outputFormat,
    signal,
    onProgress,
  } = options;

  const startTimeMs = performance.now();
  const width = metadata.width;
  const height = metadata.height;
  const duration = Math.max(0.1, metadata.duration);
  const safeFps = Math.max(15, Math.min(60, fps || metadata.fps || 30));
  const totalFrames = Math.max(1, Math.round(duration * safeFps));
  const bitrate = computeTargetBitrate(width, height, safeFps, qualityPreset);
  const compiledEraser = compileEraserMask(eraserStrokes, width, height);

  onProgress({
    phase: 'preparing',
    currentFrame: 0,
    totalFrames,
    percent: 2,
    elapsedMs: 0,
    estimatedRemainingMs: 0,
  });

  if (signal.aborted) {
    throw new DOMException('Export cancelled', 'AbortError');
  }

  const decodedAudio = metadata.hasAudio ? await decodeFileAudioBuffer(file) : null;
  const audioChannels = decodedAudio ? Math.min(2, decodedAudio.numberOfChannels) : 0;
  const rawSampleRate = decodedAudio ? decodedAudio.sampleRate : 48000;

  const plan = await selectWebCodecsPlan(
    width,
    height,
    safeFps,
    bitrate,
    outputFormat,
    rawSampleRate,
    audioChannels
  );

  // Offscreen rendering canvas locked to exact source width x height (zero downscale)
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Could not acquire 2D rendering context for video export.');
  }

  if (plan) {
    const audioSampleRate = plan.muxerAudioCodec === 'A_OPUS' ? 48000 : rawSampleRate;

    const setupMuxer = () => {
      if (plan.container === 'mp4') {
        const mp4Muxer = new Mp4Muxer({
          target: new Mp4ArrayBufferTarget(),
          video: { codec: 'avc', width, height },
          audio: plan.muxerAudioCodec
            ? { codec: 'aac', numberOfChannels: audioChannels, sampleRate: audioSampleRate }
            : undefined,
          fastStart: 'in-memory',
          firstTimestampBehavior: 'offset',
        });
        return {
          addVideoChunk: (c: EncodedVideoChunk, m?: EncodedVideoChunkMetadata) => mp4Muxer.addVideoChunk(c, m),
          addAudioChunk: (c: EncodedAudioChunk, m?: EncodedAudioChunkMetadata) => mp4Muxer.addAudioChunk(c, m),
          finalize: () => {
            mp4Muxer.finalize();
            return mp4Muxer.target.buffer;
          },
        };
      }
      const webmMuxer = new WebmMuxer({
        target: new WebmArrayBufferTarget(),
        video: {
          codec: plan.muxerVideoCodec === 'V_VP8' ? 'V_VP8' : 'V_VP9',
          width,
          height,
          frameRate: safeFps,
        },
        audio: plan.muxerAudioCodec
          ? { codec: 'A_OPUS', numberOfChannels: audioChannels, sampleRate: audioSampleRate }
          : undefined,
        firstTimestampBehavior: 'offset',
      });
      return {
        addVideoChunk: (c: EncodedVideoChunk, m?: EncodedVideoChunkMetadata) => webmMuxer.addVideoChunk(c, m),
        addAudioChunk: (c: EncodedAudioChunk, m?: EncodedAudioChunkMetadata) => webmMuxer.addAudioChunk(c, m),
        finalize: () => {
          webmMuxer.finalize();
          return webmMuxer.target.buffer;
        },
      };
    };

    // Fast Path: Mediabunny zero-seek sequential WebCodecs VideoDecoder -> VideoEncoder
    let input: Input | null = null;
    try {
      input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
      const vTrack = await input.getPrimaryVideoTrack();
      if (vTrack && (await vTrack.canDecode())) {
        const muxer = setupMuxer();
        const sink = new VideoSampleSink(vTrack);
        const result = await runFastDemuxLoop({
          sink,
          canvas,
          ctx,
          regions,
          compiledEraser,
          width,
          height,
          safeFps,
          totalFrames,
          bitrate,
          plan,
          decodedAudio,
          audioSampleRate,
          audioChannels,
          startTimeMs,
          signal,
          onProgress,
          addVideoChunk: muxer.addVideoChunk,
          addAudioChunk: muxer.addAudioChunk,
          finalizeBuffer: muxer.finalize,
          originalFilename: metadata.name,
          duration,
        });
        input.dispose();
        return result;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        input?.dispose();
        throw err;
      }
      // Fall through to HTMLVideoElement pipeline for exotic containers
    } finally {
      input?.dispose();
    }

    // Fallback WebCodecs seek pipeline for containers Mediabunny doesn't demux
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.src = objectUrl;
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Failed to load video stream for export.')), 10000);
      video.onloadeddata = () => {
        clearTimeout(t);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(t);
        reject(new Error('Error loading source video for processing.'));
      };
    });

    const muxer = setupMuxer();
    return await runSeekWebCodecsLoop({
      video,
      canvas,
      ctx,
      regions,
      compiledEraser,
      width,
      height,
      safeFps,
      totalFrames,
      bitrate,
      plan,
      decodedAudio,
      audioSampleRate,
      audioChannels,
      startTimeMs,
      signal,
      onProgress,
      addVideoChunk: muxer.addVideoChunk,
      addAudioChunk: muxer.addAudioChunk,
      finalizeBuffer: muxer.finalize,
      originalFilename: metadata.name,
      duration,
    });
  }

  // Final universal fallback for browsers without WebCodecs
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  video.playsInline = true;
  video.src = objectUrl;
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Failed to load video stream for export.')), 10000);
    video.onloadeddata = () => {
      clearTimeout(t);
      resolve();
    };
    video.onerror = () => {
      clearTimeout(t);
      reject(new Error('Error loading source video for processing.'));
    };
  });

  return await runMediaRecorderFallback({
    video,
    canvas,
    ctx,
    regions,
    compiledEraser,
    width,
    height,
    safeFps,
    totalFrames,
    bitrate,
    duration,
    originalFilename: metadata.name,
    startTimeMs,
    signal,
    onProgress,
  });
}

async function runFastDemuxLoop(params: {
  sink: VideoSampleSink;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  regions: WatermarkRegion[];
  compiledEraser: CompiledEraserMask | null;
  width: number;
  height: number;
  safeFps: number;
  totalFrames: number;
  bitrate: number;
  plan: EncoderPlan;
  decodedAudio: AudioBuffer | null;
  audioSampleRate: number;
  audioChannels: number;
  startTimeMs: number;
  signal: AbortSignal;
  onProgress: (p: ExportProgress) => void;
  addVideoChunk: (chunk: EncodedVideoChunk, meta?: EncodedVideoChunkMetadata) => void;
  addAudioChunk: (chunk: EncodedAudioChunk, meta?: EncodedAudioChunkMetadata) => void;
  finalizeBuffer: () => ArrayBuffer;
  originalFilename: string;
  duration: number;
}): Promise<ExportResult> {
  const {
    sink,
    canvas,
    ctx,
    regions,
    compiledEraser,
    width,
    height,
    safeFps,
    totalFrames,
    bitrate,
    plan,
    decodedAudio,
    audioSampleRate,
    audioChannels,
    startTimeMs,
    signal,
    onProgress,
    addVideoChunk,
    addAudioChunk,
    finalizeBuffer,
    originalFilename,
    duration,
  } = params;

  let encodeError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => addVideoChunk(chunk, meta),
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  videoEncoder.configure({
    codec: plan.videoCodec,
    width,
    height,
    bitrate,
    framerate: safeFps,
    latencyMode: 'realtime',
    hardwareAcceleration: plan.hardwareAcceleration,
  });

  const fallbackDurUs = Math.round(1_000_000 / safeFps);
  const keyFrameInterval = Math.max(15, safeFps * 2);
  let frameIdx = 0;

  try {
    for await (const sample of sink.samples()) {
      try {
        if (signal.aborted) {
          throw new DOMException('Export cancelled', 'AbortError');
        }
        if (encodeError) {
          throw encodeError;
        }

        const t = sample.timestamp;
        sample.draw(ctx, 0, 0, width, height);
        applyWatermarkEditsToContext(ctx, width, height, regions, compiledEraser, t);

        const timestampUs = Math.max(0, Math.round(t * 1_000_000));
        const durationUs =
          sample.duration && sample.duration > 0
            ? Math.round(sample.duration * 1_000_000)
            : fallbackDurUs;

        const frame = new VideoFrame(canvas, {
          timestamp: timestampUs,
          duration: durationUs,
        });

        videoEncoder.encode(frame, { keyFrame: frameIdx % keyFrameInterval === 0 });
        frame.close();
      } finally {
        sample.close();
      }

      frameIdx++;
      while (videoEncoder.encodeQueueSize > 16) {
        if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
        await new Promise((r) => setTimeout(r, 2));
      }

      if (frameIdx % 4 === 0 || frameIdx >= totalFrames) {
        const elapsedMs = performance.now() - startTimeMs;
        const doneRatio = Math.min(1, frameIdx / Math.max(1, totalFrames));
        const estimatedRemainingMs =
          doneRatio > 0.05 ? Math.max(0, (elapsedMs / doneRatio) * (1 - doneRatio)) : 0;

        onProgress({
          phase: 'processing',
          currentFrame: frameIdx,
          totalFrames: Math.max(frameIdx, totalFrames),
          percent: Math.min(92, Math.round(4 + doneRatio * 88)),
          elapsedMs,
          estimatedRemainingMs,
        });
      }
    }

    onProgress({
      phase: 'finalizing',
      currentFrame: frameIdx,
      totalFrames: Math.max(frameIdx, totalFrames),
      percent: 94,
      elapsedMs: performance.now() - startTimeMs,
      estimatedRemainingMs: 0,
    });

    await videoEncoder.flush();
    if (encodeError) throw encodeError;
  } finally {
    if (videoEncoder.state !== 'closed') {
      videoEncoder.close();
    }
  }

  let audioPreserved = false;
  if (decodedAudio && plan.audioCodec && audioChannels > 0) {
    audioPreserved = await encodeAudioBufferChunks(
      decodedAudio,
      plan.audioCodec,
      audioSampleRate,
      audioChannels,
      addAudioChunk
    );
  }

  const buffer = finalizeBuffer();
  const blob = new Blob([buffer], { type: plan.mimeType });
  const url = URL.createObjectURL(blob);
  const elapsedMs = performance.now() - startTimeMs;

  onProgress({
    phase: 'complete',
    currentFrame: frameIdx,
    totalFrames: frameIdx,
    percent: 100,
    elapsedMs,
    estimatedRemainingMs: 0,
  });

  return {
    blob,
    url,
    filename: buildCleanFilename(originalFilename, plan.container),
    mimeType: plan.mimeType,
    container: plan.container,
    codec: plan.videoCodec,
    width,
    height,
    fps: safeFps,
    duration,
    sizeBytes: blob.size,
    elapsedMs,
    audioPreserved,
  };
}

async function runSeekWebCodecsLoop(params: {
  video: HTMLVideoElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  regions: WatermarkRegion[];
  compiledEraser: CompiledEraserMask | null;
  width: number;
  height: number;
  safeFps: number;
  totalFrames: number;
  bitrate: number;
  plan: EncoderPlan;
  decodedAudio: AudioBuffer | null;
  audioSampleRate: number;
  audioChannels: number;
  startTimeMs: number;
  signal: AbortSignal;
  onProgress: (p: ExportProgress) => void;
  addVideoChunk: (chunk: EncodedVideoChunk, meta?: EncodedVideoChunkMetadata) => void;
  addAudioChunk: (chunk: EncodedAudioChunk, meta?: EncodedAudioChunkMetadata) => void;
  finalizeBuffer: () => ArrayBuffer;
  originalFilename: string;
  duration: number;
}): Promise<ExportResult> {
  const {
    video,
    canvas,
    ctx,
    regions,
    compiledEraser,
    width,
    height,
    safeFps,
    totalFrames,
    bitrate,
    plan,
    decodedAudio,
    audioSampleRate,
    audioChannels,
    startTimeMs,
    signal,
    onProgress,
    addVideoChunk,
    addAudioChunk,
    finalizeBuffer,
    originalFilename,
    duration,
  } = params;

  let encodeError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => addVideoChunk(chunk, meta),
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  videoEncoder.configure({
    codec: plan.videoCodec,
    width,
    height,
    bitrate,
    framerate: safeFps,
    latencyMode: 'realtime',
    hardwareAcceleration: plan.hardwareAcceleration,
  });

  const frameDurationUs = Math.round(1_000_000 / safeFps);
  const keyFrameInterval = Math.max(15, safeFps * 2);

  try {
    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
      if (signal.aborted) {
        throw new DOMException('Export cancelled', 'AbortError');
      }
      if (encodeError) {
        throw encodeError;
      }

      const t = Math.min(duration - 0.001, frameIdx / safeFps);
      await seekVideoToTime(video, t);

      ctx.drawImage(video, 0, 0, width, height);
      applyWatermarkEditsToContext(ctx, width, height, regions, compiledEraser, t);

      const frame = new VideoFrame(canvas, {
        timestamp: frameIdx * frameDurationUs,
        duration: frameDurationUs,
      });

      videoEncoder.encode(frame, { keyFrame: frameIdx % keyFrameInterval === 0 });
      frame.close();

      while (videoEncoder.encodeQueueSize > 8) {
        if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
        await new Promise((r) => setTimeout(r, 2));
      }

      const elapsedMs = performance.now() - startTimeMs;
      const doneRatio = (frameIdx + 1) / totalFrames;
      const estimatedRemainingMs =
        doneRatio > 0.02 ? Math.max(0, (elapsedMs / doneRatio) * (1 - doneRatio)) : 0;

      onProgress({
        phase: 'processing',
        currentFrame: frameIdx + 1,
        totalFrames,
        percent: Math.min(92, Math.round(4 + doneRatio * 88)),
        elapsedMs,
        estimatedRemainingMs,
      });
    }

    onProgress({
      phase: 'finalizing',
      currentFrame: totalFrames,
      totalFrames,
      percent: 94,
      elapsedMs: performance.now() - startTimeMs,
      estimatedRemainingMs: 0,
    });

    await videoEncoder.flush();
    if (encodeError) throw encodeError;
  } finally {
    if (videoEncoder.state !== 'closed') {
      videoEncoder.close();
    }
  }

  let audioPreserved = false;
  if (decodedAudio && plan.audioCodec && audioChannels > 0) {
    audioPreserved = await encodeAudioBufferChunks(
      decodedAudio,
      plan.audioCodec,
      audioSampleRate,
      audioChannels,
      addAudioChunk
    );
  }

  const buffer = finalizeBuffer();
  const blob = new Blob([buffer], { type: plan.mimeType });
  const url = URL.createObjectURL(blob);
  const elapsedMs = performance.now() - startTimeMs;

  onProgress({
    phase: 'complete',
    currentFrame: totalFrames,
    totalFrames,
    percent: 100,
    elapsedMs,
    estimatedRemainingMs: 0,
  });

  return {
    blob,
    url,
    filename: buildCleanFilename(originalFilename, plan.container),
    mimeType: plan.mimeType,
    container: plan.container,
    codec: plan.videoCodec,
    width,
    height,
    fps: safeFps,
    duration,
    sizeBytes: blob.size,
    elapsedMs,
    audioPreserved,
  };
}

async function runMediaRecorderFallback(params: {
  video: HTMLVideoElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  regions: WatermarkRegion[];
  compiledEraser: CompiledEraserMask | null;
  width: number;
  height: number;
  safeFps: number;
  totalFrames: number;
  bitrate: number;
  duration: number;
  originalFilename: string;
  startTimeMs: number;
  signal: AbortSignal;
  onProgress: (p: ExportProgress) => void;
}): Promise<ExportResult> {
  const {
    video,
    canvas,
    ctx,
    regions,
    compiledEraser,
    width,
    height,
    safeFps,
    totalFrames,
    bitrate,
    duration,
    originalFilename,
    startTimeMs,
    signal,
    onProgress,
  } = params;

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const stream = canvas.captureStream(safeFps);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: bitrate,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  video.currentTime = 0;
  await seekVideoToTime(video, 0);

  return await new Promise<ExportResult>((resolve, reject) => {
    let rafId = 0;
    let aborted = false;

    const cleanup = () => {
      cancelAnimationFrame(rafId);
      video.pause();
      signal.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      aborted = true;
      cleanup();
      if (recorder.state !== 'inactive') recorder.stop();
      reject(new DOMException('Export cancelled', 'AbortError'));
    };

    signal.addEventListener('abort', onAbort, { once: true });

    recorder.onerror = () => {
      cleanup();
      reject(new Error('MediaRecorder encoding failed.'));
    };

    recorder.onstop = () => {
      cleanup();
      if (aborted) return;
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const elapsedMs = performance.now() - startTimeMs;
      onProgress({
        phase: 'complete',
        currentFrame: totalFrames,
        totalFrames,
        percent: 100,
        elapsedMs,
        estimatedRemainingMs: 0,
      });
      resolve({
        blob,
        url,
        filename: buildCleanFilename(originalFilename, 'webm'),
        mimeType: 'video/webm',
        container: 'webm',
        codec: 'vp9',
        width,
        height,
        fps: safeFps,
        duration,
        sizeBytes: blob.size,
        elapsedMs,
        audioPreserved: false,
      });
    };

    recorder.start(100);
    video.play().catch(() => {});

    const renderLoop = () => {
      if (aborted) return;
      const curTime = video.currentTime;
      ctx.drawImage(video, 0, 0, width, height);
      applyWatermarkEditsToContext(ctx, width, height, regions, compiledEraser, curTime);

      const ratio = Math.min(1, curTime / duration);
      const elapsedMs = performance.now() - startTimeMs;
      onProgress({
        phase: 'processing',
        currentFrame: Math.round(ratio * totalFrames),
        totalFrames,
        percent: Math.min(95, Math.round(ratio * 95)),
        elapsedMs,
        estimatedRemainingMs: ratio > 0.05 ? (elapsedMs / ratio) * (1 - ratio) : 0,
      });

      if (video.ended || curTime >= duration - 0.02) {
        recorder.stop();
        return;
      }
      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
  });
}
