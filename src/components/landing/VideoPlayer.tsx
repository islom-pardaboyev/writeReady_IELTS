import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { Maximize, Minimize, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';

const SPEEDS = [1, 1.25, 1.5, 2, 0.75];
const HIDE_AFTER_MS = 2500;

function formatTime(s: number) {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

const CTRL_BTN =
  'grid size-9 shrink-0 place-items-center rounded-full text-white transition-colors duration-150 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';

/** The landing page's video player: our own controls in the site's style instead of the browser's. */
export function VideoPlayer({ src, poster, title, portrait = false }: { src: string; poster?: string; title: string; /** A 9:16 phone video: a narrow player, so the volume slider and the total time are left out. */ portrait?: boolean }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  // The poster picture (about 85 KB each) is fetched only when the player is near the screen, not with the first paint.
  const [nearView, setNearView] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const el = wrapRef.current;
    if (nearView || !el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNearView(true); io.disconnect(); } }, { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [nearView]);
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<number | undefined>(undefined);

  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [speed, setSpeed] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [idle, setIdle] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  const [hover, setHover] = useState<{ x: number; t: number } | null>(null);

  const wake = useCallback(() => {
    setIdle(false);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setIdle(true), HIDE_AFTER_MS);
  }, []);

  useEffect(() => () => window.clearTimeout(hideTimer.current), []);

  useEffect(() => {
    const onFs = () => setFullscreen(document.fullscreenElement === wrapRef.current);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const [tilt, setTilt] = useState(0);
  const lastMove = useRef<{ x: number; at: number } | null>(null);
  const settle = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(settle.current), []);

  const toggle = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused || v.ended) {
      // Pause the other video on the page so two never play at once.
      document.querySelectorAll('video').forEach((o) => o !== v && o.pause());
      void v.play();
    } else {
      v.pause();
    }
  }, []);

  const seekTo = useCallback((t: number) => {
    const v = videoRef.current;
    if (!v || !Number.isFinite(v.duration)) return;
    v.currentTime = Math.min(Math.max(t, 0), v.duration);
    setTime(v.currentTime);
  }, []);

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    if (!v.muted && v.volume === 0) v.volume = 1;
  };

  const toggleFullscreen = () => {
    const el = wrapRef.current;
    const v = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (el?.requestFullscreen) void el.requestFullscreen();
    else v?.webkitEnterFullscreen?.(); // iPhone Safari only allows the video itself.
  };

  const cycleSpeed = () => {
    const v = videoRef.current;
    if (!v) return;
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    v.playbackRate = next;
    setSpeed(next);
  };

  const timeAt = (clientX: number) => {
    const r = trackRef.current?.getBoundingClientRect();
    if (!r || !duration) return { x: 0, t: 0 };
    const x = Math.min(Math.max(clientX - r.left, 0), r.width);
    return { x, t: (x / r.width) * duration };
  };

  const onTrackDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setScrubbing(true);
    seekTo(timeAt(e.clientX).t);
  };
  const onTrackMove = (e: PointerEvent<HTMLDivElement>) => {
    const p = timeAt(e.clientX);
    setHover(p);
    swing(e.clientX, e.timeStamp);
    if (scrubbing) seekTo(p.t);
  };
  const onTrackUp = () => setScrubbing(false);

  // The time bubble swings with how fast it is moved: it trails behind, then
  // hangs straight again once the pointer rests.
  const swing = (x: number, at: number) => {
    const prev = lastMove.current;
    lastMove.current = { x, at };
    if (!prev || at - prev.at > 100 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const speed = (x - prev.x) / Math.max(8, at - prev.at); // px per ms
    setTilt(Math.max(-24, Math.min(24, -speed * 16)));
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => setTilt(0), 90);
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!started) return;
    const v = videoRef.current;
    if (!v) return;
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'k') toggle();
    else if (k === 'arrowright' || k === 'l') seekTo(v.currentTime + 5);
    else if (k === 'arrowleft' || k === 'j') seekTo(v.currentTime - 5);
    else if (k === 'm') toggleMute();
    else if (k === 'f') toggleFullscreen();
    else return;
    e.preventDefault();
    wake();
  };

  const progress = duration ? (time / duration) * 100 : 0;
  const bufferedPct = duration ? (buffered / duration) * 100 : 0;
  const showControls = started && (!playing || !idle || scrubbing);
  const shownVolume = muted ? 0 : volume;

  return (
    <div
      ref={wrapRef}
      onKeyDown={onKey}
      onPointerMove={started ? wake : undefined}
      onPointerLeave={() => playing && setIdle(true)}
      className={`group/player relative ${portrait ? 'aspect-[9/16]' : 'aspect-video'} w-full overflow-hidden bg-black select-none ${showControls || !started ? '' : 'cursor-none'}`}
    >
      <video
        ref={videoRef}
        preload="none"
        poster={nearView ? poster : undefined}
        playsInline
        onClick={toggle}
        onPlay={() => { setStarted(true); setPlaying(true); setEnded(false); wake(); }}
        onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setEnded(true); }}
        onWaiting={() => setWaiting(true)}
        onPlaying={() => setWaiting(false)}
        onCanPlay={() => setWaiting(false)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onDurationChange={(e) => setDuration(e.currentTarget.duration)}
        onTimeUpdate={(e) => { if (!scrubbing) setTime(e.currentTarget.currentTime); }}
        onProgress={(e) => {
          const b = e.currentTarget.buffered;
          if (b.length) setBuffered(b.end(b.length - 1));
        }}
        onVolumeChange={(e) => { setMuted(e.currentTarget.muted); setVolume(e.currentTarget.volume); }}
        className="block size-full object-contain"
      >
        <source src={src} type="video/mp4" />
        Your browser can't play this video. <a href={src}>Download it</a> instead.
      </video>

      {/* Start / replay button over the poster */}
      {(!started || ended) && (
        <button
          type="button"
          onClick={toggle}
          aria-label={ended ? `Watch again: ${title}` : `Play video: ${title}`}
          className="group/start absolute inset-0 grid place-items-center bg-gradient-to-t from-black/45 via-black/10 to-transparent focus-visible:outline-none"
        >
          <span className="grid size-[72px] place-items-center rounded-full bg-[var(--lime)] text-[#14132b] shadow-[0_14px_32px_-10px_rgb(0_0_0/0.6)] ring-8 ring-[color-mix(in_srgb,var(--lime)_30%,transparent)] transition-transform duration-200 group-hover/start:scale-105 group-focus-visible/start:ring-white motion-reduce:transition-none sm:size-20">
            {ended ? <RotateCcw className="size-8" aria-hidden="true" /> : <Play className="ml-1 size-8 fill-current" aria-hidden="true" />}
          </span>
        </button>
      )}

      {/* Loading spinner */}
      {started && waiting && playing && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
          <span className="size-12 animate-spin rounded-full border-4 border-white/25 border-t-white motion-reduce:animate-none" />
        </div>
      )}

      {/* Control bar */}
      {started && (
        <div
          className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-3 pb-2.5 pt-10 transition-opacity duration-200 sm:px-4 ${showControls ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        >
          {/* Scrubber */}
          <div
            ref={trackRef}
            role="slider"
            tabIndex={0}
            aria-label="Seek"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(time)}
            aria-valuetext={`${formatTime(time)} of ${formatTime(duration)}`}
            onPointerDown={onTrackDown}
            onPointerMove={onTrackMove}
            onPointerUp={onTrackUp}
            onPointerLeave={() => setHover(null)}
            className="group/track relative flex h-5 cursor-pointer touch-none items-center focus-visible:outline-none"
          >
            <div className="relative h-1 w-full overflow-hidden rounded-full bg-white/25 transition-[height] duration-150 group-hover/track:h-1.5 group-focus-visible/track:h-1.5">
              <div className="absolute inset-y-0 left-0 bg-white/35" style={{ width: `${bufferedPct}%` }} />
              <div className="absolute inset-y-0 left-0 rounded-full bg-[var(--lime)]" style={{ width: `${progress}%` }} />
            </div>
            <span
              aria-hidden="true"
              className={`absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--lime)] shadow-[0_0_0_4px_rgb(255_255_255/0.35)] transition-transform duration-150 ${scrubbing ? 'scale-100' : 'scale-0 group-hover/track:scale-100 group-focus-visible/track:scale-100'}`}
              style={{ left: `${progress}%` }}
            />
            {hover && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-6 origin-bottom -translate-x-1/2 rounded-md bg-white px-2 py-0.5 font-mono text-xs font-semibold text-field-ink shadow transition-[rotate] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none"
                style={{ left: hover.x, rotate: `${tilt}deg` }}
              >
                {formatTime(hover.t)}
              </span>
            )}
          </div>

          {/* Buttons */}
          <div className="mt-1 flex items-center gap-1">
            <button type="button" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'} className={CTRL_BTN}>
              {playing ? <Pause className="size-5 fill-current" aria-hidden="true" /> : <Play className="ml-0.5 size-5 fill-current" aria-hidden="true" />}
            </button>

            <div className="group/vol flex items-center">
              <button type="button" onClick={toggleMute} aria-label={muted || volume === 0 ? 'Unmute' : 'Mute'} className={CTRL_BTN}>
                {muted || volume === 0 ? <VolumeX className="size-5" aria-hidden="true" /> : <Volume2 className="size-5" aria-hidden="true" />}
              </button>
              {!portrait && <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={shownVolume}
                aria-label="Volume"
                onChange={(e) => {
                  const v = videoRef.current;
                  if (!v) return;
                  v.volume = Number(e.target.value);
                  v.muted = v.volume === 0;
                }}
                style={{ background: `linear-gradient(to right, #fff ${shownVolume * 100}%, rgb(255 255 255 / 0.3) ${shownVolume * 100}%)` }}
                className="vp-volume hidden h-1 w-0 cursor-pointer appearance-none rounded-full opacity-0 transition-[width,opacity,margin] duration-200 group-hover/vol:mr-2 group-hover/vol:w-20 group-hover/vol:opacity-100 focus-visible:mr-2 focus-visible:w-20 focus-visible:opacity-100 focus-visible:outline-none sm:block"
              />}
            </div>

            <span className="ml-1 font-mono text-[0.8125rem] font-semibold tabular-nums text-white">
              {formatTime(time)}
              {!portrait && <span className="text-white/60"> / {formatTime(duration)}</span>}
            </span>

            <div className="ml-auto flex items-center gap-1">
              <button
                type="button"
                onClick={cycleSpeed}
                aria-label={`Playback speed ${speed}x`}
                className="h-7 min-w-[3rem] rounded-full bg-white/15 px-2.5 font-mono text-xs font-bold text-white transition-colors duration-150 hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {speed}×
              </button>
              <button type="button" onClick={toggleFullscreen} aria-label={fullscreen ? 'Exit full screen' : 'Full screen'} className={CTRL_BTN}>
                {fullscreen ? <Minimize className="size-5" aria-hidden="true" /> : <Maximize className="size-5" aria-hidden="true" />}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
