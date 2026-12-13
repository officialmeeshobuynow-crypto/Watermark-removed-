import { Muxer as WebmMuxer, ArrayBufferTarget as WebmArrayBufferTarget } from 'webm-muxer';
import type { WatermarkRegion } from '../types/watermark';

export const SAMPLE_CLIP_WATERMARK_REGION: Omit<WatermarkRegion, 'id'> = {
  label: 'Corner Watermark',
  x: 0.72,
  y: 0.82,
  width: 0.24,
  height: 0.11,
  useFullDuration: true,
  startTime: 0,
  endTime: 3,
  mode: 'smart-inpaint',
  feather: 6,
  patchOffsetX: 0,
  patchOffsetY: -0.14,
};

function drawBackdropLayer(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#0f172a');
  sky.addColorStop(0.5, '#1e3a5f');
  sky.addColorStop(0.82, '#3b6998');
  sky.addColorStop(1, '#1e293b');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Distant ridge silhouette
  ctx.fillStyle = '#172554';
  ctx.beginPath();
  ctx.moveTo(0, height * 0.72);
  ctx.lineTo(width * 0.18, height * 0.56);
  ctx.lineTo(width * 0.38, height * 0.65);
  ctx.lineTo(width * 0.6, height * 0.5);
  ctx.lineTo(width * 0.84, height * 0.62);
  ctx.lineTo(width, height * 0.54);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();

  // Foreground lake surface
  const lake = ctx.createLinearGradient(0, height * 0.7, 0, height);
  lake.addColorStop(0, '#1e3a5f');
  lake.addColorStop(1, '#0c192c');
  ctx.fillStyle = lake;
  ctx.fillRect(0, height * 0.7, width, height * 0.3);

  // Crisp architectural ring in center-left for visual sharpness verification
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.24)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(width * 0.22, height * 0.35, 42, 0, Math.PI * 2);
  ctx.stroke();
}

function drawSampleFrame(
  ctx: CanvasRenderingContext2D,
  backdrop: HTMLCanvasElement,
  width: number,
  height: number,
  progress: number
): void {
  ctx.drawImage(backdrop, 0, 0);

  // Subtle moving atmospheric glow
  const sunX = width * (0.28 + 0.14 * Math.sin(progress * Math.PI * 2));
  const sunY = height * 0.38;
  const glow = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, width * 0.32);
  glow.addColorStop(0, 'rgba(251, 191, 36, 0.35)');
  glow.addColorStop(0.5, 'rgba(249, 115, 22, 0.12)');
  glow.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height * 0.72);

  // Subtle animated light bars on water
  for (let i = 0; i < 12; i++) {
    const y = height * (0.73 + i * 0.02);
    const shift = Math.sin(progress * Math.PI * 4 + i * 0.8) * 26;
    const barW = 90 + (i % 3) * 40;
    ctx.fillStyle = `rgba(253, 224, 71, ${0.14 - i * 0.008})`;
    ctx.fillRect(sunX - barW / 2 + shift, y, barW, 2);
  }

  // Persistent semi-transparent watermark in bottom-right corner
  const wmX = width * 0.735;
  const wmY = height * 0.835;
  const wmW = width * 0.21;
  const wmH = height * 0.08;

  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(wmX, wmY, wmW, wmH, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DEMO WATERMARK', wmX + wmW / 2, wmY + wmH / 2);
  ctx.restore();
}

/**
 * Generates a real 1280x720 WebM video locally in the browser
 * so users can test watermark removal offline without uploading anything.
 */
export async function generateSampleVideoFile(): Promise<File> {
  const width = 1280;
  const height = 720;
  const fps = 24;
  const durationSec = 2.5;
  const totalFrames = Math.round(fps * durationSec);

  const backdrop = document.createElement('canvas');
  backdrop.width = width;
  backdrop.height = height;
  const bCtx = backdrop.getContext('2d');
  if (!bCtx) {
    throw new Error('Could not initialize 2D backdrop canvas for sample clip generation.');
  }
  drawBackdropLayer(bCtx, width, height);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas for sample clip generation.');
  }

  // Prefer deterministic WebCodecs WebM encoding (VP8 first for instant local generation)
  if (typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined') {
    const codecs = ['vp8', 'vp09.00.10.08'] as const;
    const hwModes: HardwareAcceleration[] = ['prefer-hardware', 'no-preference'];

    for (const codec of codecs) {
      let chosenHw: HardwareAcceleration | null = null;
      for (const hardwareAcceleration of hwModes) {
        try {
          const support = await VideoEncoder.isConfigSupported({
            codec,
            width,
            height,
            bitrate: 8_000_000,
            framerate: fps,
            latencyMode: 'realtime',
            hardwareAcceleration,
          });
          if (support.supported) {
            chosenHw = hardwareAcceleration;
            break;
          }
        } catch {
          // Try next acceleration mode
        }
      }

      if (chosenHw) {
        const muxer = new WebmMuxer({
          target: new WebmArrayBufferTarget(),
          video: {
            codec: codec === 'vp8' ? 'V_VP8' : 'V_VP9',
            width,
            height,
            frameRate: fps,
          },
          firstTimestampBehavior: 'offset',
        });

        let encodeError: Error | null = null;
        const encoder = new VideoEncoder({
          output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
          error: (err) => {
            encodeError = err instanceof Error ? err : new Error(String(err));
          },
        });

        encoder.configure({
          codec,
          width,
          height,
          bitrate: 8_000_000,
          framerate: fps,
          latencyMode: 'realtime',
          hardwareAcceleration: chosenHw,
        });

        const frameDurationUs = Math.round(1_000_000 / fps);
        for (let i = 0; i < totalFrames; i++) {
          if (encodeError) throw encodeError;
          drawSampleFrame(ctx, backdrop, width, height, i / totalFrames);
          const frame = new VideoFrame(canvas, {
            timestamp: i * frameDurationUs,
            duration: frameDurationUs,
          });
          encoder.encode(frame, { keyFrame: i % 24 === 0 });
          frame.close();
          if (encoder.encodeQueueSize > 16) {
            await new Promise((r) => setTimeout(r, 4));
          }
        }

        await encoder.flush();
        encoder.close();
        if (encodeError) throw encodeError;
        muxer.finalize();

        const blob = new Blob([muxer.target.buffer], { type: 'video/webm' });
        return new File([blob], 'twilight_lake_sample.webm', { type: 'video/webm' });
      }
    }
  }

  // Fallback to MediaRecorder if WebCodecs is unavailable
  const stream = canvas.captureStream(fps);
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 10_000_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  return await new Promise<File>((resolve, reject) => {
    recorder.onerror = () => reject(new Error('Failed to record sample clip.'));
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      resolve(new File([blob], 'twilight_lake_sample.webm', { type: 'video/webm' }));
    };

    recorder.start();
    let frame = 0;
    const timer = setInterval(() => {
      drawSampleFrame(ctx, backdrop, width, height, frame / totalFrames);
      frame++;
      if (frame >= totalFrames) {
        clearInterval(timer);
        recorder.stop();
      }
    }, Math.round(1000 / fps));
  });
}
