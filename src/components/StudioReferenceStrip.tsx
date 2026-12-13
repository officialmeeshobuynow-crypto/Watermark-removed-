import { Lock, Sparkles } from 'lucide-react';

export function StudioReferenceStrip() {
  return (
    <section
      aria-label="Quality and Privacy Architecture"
      className="mx-auto w-full max-w-[1200px] px-6 py-12"
    >
      <div className="grid gap-8 border-t border-zinc-800/80 pt-10 md:grid-cols-3">
        <div id="quality-engine">
          <div className="flex items-center gap-2.5 text-zinc-100">
            <Sparkles className="h-4 w-4 text-blue-400 shrink-0" aria-hidden="true" />
            <h3 className="font-display text-base font-semibold">Pixel-Exact Quality Preservation</h3>
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
            Frames are decoded and re-encoded at your video&apos;s exact native dimensions using WebCodecs high-bitrate output. Pixels outside your watermark mask are never altered.
          </p>
        </div>

        <div id="privacy">
          <div className="flex items-center gap-2.5 text-zinc-100">
            <Lock className="h-4 w-4 text-blue-400 shrink-0" aria-hidden="true" />
            <h3 className="font-display text-base font-semibold">100% Offline Processing</h3>
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
            Your videos never leave your device or touch a cloud server. All frame analysis, harmonic inpainting, and audio muxing execute directly inside your browser.
          </p>
        </div>

        <div id="shortcuts">
          <h3 className="font-display text-base font-semibold text-zinc-100">Keyboard Shortcuts</h3>
          <dl className="mt-2.5 space-y-1.5 text-sm">
            <div className="flex items-center justify-between text-zinc-400">
              <dt>Play or Pause</dt>
              <dd className="font-mono text-xs text-zinc-300">Space</dd>
            </div>
            <div className="flex items-center justify-between text-zinc-400">
              <dt>Step Single Frame</dt>
              <dd className="font-mono text-xs text-zinc-300">Left / Right</dd>
            </div>
            <div className="flex items-center justify-between text-zinc-400">
              <dt>Delete Selected Mask</dt>
              <dd className="font-mono text-xs text-zinc-300">Delete / Backspace</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
