import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampRegion,
  computeTargetBitrate,
  inpaintMaskedPixels,
  inpaintRegionBuffer,
  isRegionActiveAtTime,
  normalizedToPixelRect,
  rasterizeEraserStrokes,
  rasterizeEraserSubMask,
} from './inpaint';
import { buildCleanFilename, formatBitrate, formatBytes, formatDuration } from './format';
import type { WatermarkRegion } from '../types/watermark';

function makeSolidBuffer(width: number, height: number, r: number, g: number, b: number): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    buf[i * 4] = r;
    buf[i * 4 + 1] = g;
    buf[i * 4 + 2] = b;
    buf[i * 4 + 3] = 255;
  }
  return buf;
}

test('clampRegion enforces bounds and minimum size', () => {
  const clamped = clampRegion({
    id: 'r1',
    label: 'Watermark',
    x: 0.98,
    y: -0.2,
    width: 0.001,
    height: 1.5,
    useFullDuration: true,
    startTime: -5,
    endTime: -10,
    mode: 'smart-inpaint',
    feather: 99,
    patchOffsetX: -2,
    patchOffsetY: 2,
  });

  assert.ok(clamped.width >= 0.015);
  assert.equal(clamped.height, 1);
  assert.ok(clamped.x + clamped.width <= 1.00001);
  assert.equal(clamped.y, 0);
  assert.equal(clamped.feather, 24);
  assert.equal(clamped.startTime, 0);
  assert.equal(clamped.endTime, 0);
  assert.equal(clamped.patchOffsetX, -0.5);
  assert.equal(clamped.patchOffsetY, 0.5);
});

test('normalizedToPixelRect converts normalized coordinates cleanly', () => {
  const rect = normalizedToPixelRect({ x: 0.75, y: 0.8, width: 0.2, height: 0.1 }, 1920, 1080);
  assert.deepEqual(rect, { x: 1440, y: 864, width: 384, height: 108 });
});

test('isRegionActiveAtTime respects full duration and custom intervals', () => {
  const full: WatermarkRegion = {
    id: 'a',
    label: 'Logo',
    x: 0.1,
    y: 0.1,
    width: 0.1,
    height: 0.1,
    useFullDuration: true,
    startTime: 2,
    endTime: 4,
    mode: 'smart-inpaint',
    feather: 4,
    patchOffsetX: 0,
    patchOffsetY: 0,
  };
  assert.equal(isRegionActiveAtTime(full, 0), true);
  assert.equal(isRegionActiveAtTime(full, 12.5), true);

  const timed: WatermarkRegion = { ...full, useFullDuration: false };
  assert.equal(isRegionActiveAtTime(timed, 1.5), false);
  assert.equal(isRegionActiveAtTime(timed, 2.0), true);
  assert.equal(isRegionActiveAtTime(timed, 3.2), true);
  assert.equal(isRegionActiveAtTime(timed, 4.5), false);
});

test('smart-inpaint removes a bright watermark on a uniform background without touching exterior pixels', () => {
  const w = 64;
  const h = 48;
  const buf = makeSolidBuffer(w, h, 32, 64, 128);

  // Paint bright white watermark inside rect (20, 16, 16, 10)
  for (let y = 16; y < 26; y++) {
    for (let x = 20; x < 36; x++) {
      const i = (y * w + x) * 4;
      buf[i] = 255;
      buf[i + 1] = 255;
      buf[i + 2] = 255;
    }
  }

  const beforeSnapshot = new Uint8ClampedArray(buf);
  inpaintRegionBuffer(buf, w, h, { x: 20, y: 16, width: 16, height: 10 }, {
    mode: 'smart-inpaint',
    feather: 0,
  });

  // Every pixel outside the rect must be 100% bit-for-bit identical
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const inside = x >= 20 && x < 36 && y >= 16 && y < 26;
      const i = (y * w + x) * 4;
      if (!inside) {
        assert.equal(buf[i], beforeSnapshot[i]);
        assert.equal(buf[i + 1], beforeSnapshot[i + 1]);
        assert.equal(buf[i + 2], beforeSnapshot[i + 2]);
      } else {
        // Inside pixels should now match the surrounding blue background within tolerance
        assert.ok(Math.abs(buf[i] - 32) <= 6, `Red mismatch at (${x},${y}): ${buf[i]}`);
        assert.ok(Math.abs(buf[i + 1] - 64) <= 6, `Green mismatch at (${x},${y}): ${buf[i + 1]}`);
        assert.ok(Math.abs(buf[i + 2] - 128) <= 6, `Blue mismatch at (${x},${y}): ${buf[i + 2]}`);
      }
    }
  }
});

test('patch-clone and soft-blur also preserve every exterior pixel identically', () => {
  const w = 48;
  const h = 48;
  for (const mode of ['patch-clone', 'soft-blur'] as const) {
    const buf = makeSolidBuffer(w, h, 80, 90, 100);
    for (let y = 18; y < 28; y++) {
      for (let x = 18; x < 28; x++) {
        const i = (y * w + x) * 4;
        buf[i] = 240;
        buf[i + 1] = 20;
        buf[i + 2] = 20;
      }
    }
    const snapshot = new Uint8ClampedArray(buf);
    inpaintRegionBuffer(buf, w, h, { x: 18, y: 18, width: 10, height: 10 }, {
      mode,
      feather: 2,
      patchOffsetX: 0,
      patchOffsetY: -0.25,
    });

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const inside = x >= 18 && x < 28 && y >= 18 && y < 28;
        if (!inside) {
          const i = (y * w + x) * 4;
          assert.equal(buf[i], snapshot[i]);
          assert.equal(buf[i + 1], snapshot[i + 1]);
          assert.equal(buf[i + 2], snapshot[i + 2]);
        }
      }
    }
    // Center pixel in patch-clone should match clean background
    if (mode === 'patch-clone') {
      const center = (23 * w + 23) * 4;
      assert.equal(buf[center], 80);
      assert.equal(buf[center + 1], 90);
      assert.equal(buf[center + 2], 100);
    }
  }
});

test('computeTargetBitrate scales cleanly for 1080p and 4K native presets', () => {
  const hd = computeTargetBitrate(1920, 1080, 30, 'native-max');
  const uhd = computeTargetBitrate(3840, 2160, 60, 'native-max');
  const high = computeTargetBitrate(1920, 1080, 30, 'high');
  assert.ok(hd >= 20_000_000);
  assert.ok(uhd >= hd);
  assert.ok(hd > high);
});

test('format utilities produce expected tabular strings', () => {
  assert.equal(formatDuration(65.43), '01:05.4');
  assert.equal(formatBytes(1024 * 1024 * 12.5), '12.5 MB');
  assert.equal(formatBitrate(24_000_000), '24.0 Mbps');
  assert.equal(buildCleanFilename('My Holiday Video (Final).mov', 'mp4'), 'My_Holiday_Video_Final_clean.mp4');
});

test('rasterizeEraserStrokes paints circular strokes, supports restore strokes, and bounds tightly', () => {
  const w = 60;
  const h = 40;
  const { mask, bounds } = rasterizeEraserStrokes(
    [
      {
        id: 's1',
        points: [
          { x: 0.3, y: 0.5 },
          { x: 0.5, y: 0.5 },
        ],
        radiusPx: 4,
        erase: true,
      },
      {
        id: 's2',
        points: [{ x: 0.5, y: 0.5 }],
        radiusPx: 4,
        erase: false,
      },
    ],
    w,
    h
  );

  assert.ok(bounds !== null);
  // Point (0.3, 0.5) => (18, 20) must be masked
  assert.equal(mask[20 * w + 18], 1);
  // Restored point (0.5, 0.5) => (30, 20) must be unmasked
  assert.equal(mask[20 * w + 30], 0);
});

test('inpaintMaskedPixels cleanly removes freehand watermark stroke without touching unmasked pixels', () => {
  const w = 64;
  const h = 48;
  const buf = makeSolidBuffer(w, h, 40, 110, 170);

  // Draw bright horizontal watermark stroke across center
  for (let y = 21; y <= 25; y++) {
    for (let x = 20; x <= 40; x++) {
      const i = (y * w + x) * 4;
      buf[i] = 255;
      buf[i + 1] = 255;
      buf[i + 2] = 255;
    }
  }

  const { mask, bounds } = rasterizeEraserStrokes(
    [
      {
        id: 'e1',
        points: [
          { x: 20 / w, y: 23 / h },
          { x: 40 / w, y: 23 / h },
        ],
        radiusPx: 3,
        erase: true,
      },
    ],
    w,
    h
  );

  assert.ok(bounds !== null);
  const before = new Uint8ClampedArray(buf);
  inpaintMaskedPixels(buf, w, h, mask, bounds);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const gi = y * w + x;
      const pi = gi * 4;
      if (mask[gi] === 0) {
        assert.equal(buf[pi], before[pi]);
        assert.equal(buf[pi + 1], before[pi + 1]);
        assert.equal(buf[pi + 2], before[pi + 2]);
      } else {
        assert.ok(Math.abs(buf[pi] - 40) <= 6, `Red mismatch at (${x},${y}): ${buf[pi]}`);
        assert.ok(Math.abs(buf[pi + 1] - 110) <= 6, `Green mismatch at (${x},${y}): ${buf[pi + 1]}`);
        assert.ok(Math.abs(buf[pi + 2] - 170) <= 6, `Blue mismatch at (${x},${y}): ${buf[pi + 2]}`);
      }
    }
  }
});

test('inpaintMaskedPixels produces scratch-free silky continuity across wide multi-stroke gradients and resists perimeter jitter', () => {
  const w = 160;
  const h = 120;
  const makeGradientFrame = (jitterSeed: number) => {
    const buf = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        // Smooth gradient + tiny compression jitter on odd/even frames
        const j = ((x * 13 + y * 29 + jitterSeed) % 5) - 2;
        buf[i] = Math.min(255, Math.max(0, Math.round(30 + (x / w) * 110 + j)));
        buf[i + 1] = Math.min(255, Math.max(0, Math.round(50 + (y / h) * 90 - j)));
        buf[i + 2] = Math.min(255, Math.max(0, Math.round(110 + ((x + y) / (w + h)) * 70 + j)));
        buf[i + 3] = 255;
      }
    }
    // Paint thick bright white watermark block inside (56..104, 44..76)
    for (let y = 48; y <= 72; y++) {
      for (let x = 60; x <= 100; x++) {
        const i = (y * w + x) * 4;
        buf[i] = 255;
        buf[i + 1] = 255;
        buf[i + 2] = 255;
      }
    }
    return buf;
  };

  const strokes = [
    {
      id: 'wide1',
      points: [
        { x: 60 / w, y: 56 / h },
        { x: 100 / w, y: 56 / h },
        { x: 100 / w, y: 66 / h },
        { x: 60 / w, y: 66 / h },
      ],
      radiusPx: 14,
      erase: true,
    },
  ];

  const sub = rasterizeEraserSubMask(strokes, w, h, 12);
  assert.ok(sub !== null);
  const { mask, bounds } = rasterizeEraserStrokes(strokes, w, h);
  assert.ok(bounds !== null);

  const frameA = makeGradientFrame(1);
  const frameB = makeGradientFrame(3);
  inpaintMaskedPixels(frameA, w, h, mask, bounds);
  inpaintMaskedPixels(frameB, w, h, mask, bounds);

  // Check smoothness (zero radial/diagonal BFS scratches) & frame-to-frame stability in the interior
  let maxStepDiff = 0;
  let maxTemporalDiff = 0;
  for (let y = 50; y <= 70; y++) {
    for (let x = 62; x <= 98; x++) {
      const i = (y * w + x) * 4;
      const right = (y * w + (x + 1)) * 4;
      const down = ((y + 1) * w + x) * 4;
      const dx = Math.max(
        Math.abs(frameA[i] - frameA[right]),
        Math.abs(frameA[i + 1] - frameA[right + 1]),
        Math.abs(frameA[i + 2] - frameA[right + 2])
      );
      const dy = Math.max(
        Math.abs(frameA[i] - frameA[down]),
        Math.abs(frameA[i + 1] - frameA[down + 1]),
        Math.abs(frameA[i + 2] - frameA[down + 2])
      );
      maxStepDiff = Math.max(maxStepDiff, dx, dy);

      const tDiff = Math.max(
        Math.abs(frameA[i] - frameB[i]),
        Math.abs(frameA[i + 1] - frameB[i + 1]),
        Math.abs(frameA[i + 2] - frameB[i + 2])
      );
      maxTemporalDiff = Math.max(maxTemporalDiff, tDiff);
    }
  }

  assert.ok(maxStepDiff <= 5, `Detected scratch/crease discontinuity step=${maxStepDiff}`);
  assert.ok(maxTemporalDiff <= 3, `Detected temporal flicker diff=${maxTemporalDiff}`);
});
