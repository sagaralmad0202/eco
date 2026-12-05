import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Free-rotate viewer. The model follows the mouse (or finger) continuously:
 * drag to turn, let go and it keeps spinning with momentum, then eases to a
 * stop. Before the first touch it turns slowly by itself.
 *
 * Frames are photos in rotation order, spread evenly around 360°
 * (front → side → back → other side, or a full 24–36 frame turntable set).
 * Between two frames the viewer blends them over a narrow window, so a clean
 * photo is on screen most of the time; with a full turntable set the blend
 * is barely visible and the spin looks smooth.
 *
 * frames: [{ src, srcSet?, label, mirrored? }]
 */
const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const wrap = (deg) => ((deg % 360) + 360) % 360;
const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const AUTO_SPEED = 24; // degrees per second while idle
const FRICTION = 0.92; // momentum decay per frame
const KEY_STEP = 15; // degrees per arrow-key press

export default function Spin360({ frames, alt, onClose }) {
  const count = frames.length;
  const per = 360 / count;

  const [angle, setAngle] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [touched, setTouched] = useState(false);

  const rootRef = useRef(null);
  const angleRef = useRef(0);
  const drag = useRef(null);
  const raf = useRef(0);
  const mode = useRef("auto"); // auto | drag | coast | tween | idle
  const velocity = useRef(0); // degrees per frame
  const tween = useRef(null);
  const reduced = prefersReducedMotion();

  const setA = useCallback((deg) => {
    angleRef.current = deg;
    setAngle(deg);
  }, []);

  // One animation loop drives idle spin, momentum and button tweens.
  const tickRef = useRef(null);
  const lastTick = useRef(undefined);
  useEffect(() => {
    tickRef.current = (now) => {
      const dt = Math.min(64, now - (lastTick.current ?? now));
      lastTick.current = now;

      if (mode.current === "auto") {
        setA(angleRef.current + (AUTO_SPEED * dt) / 1000);
      } else if (mode.current === "coast") {
        velocity.current *= FRICTION;
        if (Math.abs(velocity.current) < 0.05) {
          mode.current = "idle";
        } else {
          setA(angleRef.current + velocity.current);
        }
      } else if (mode.current === "tween" && tween.current) {
        const tw = tween.current;
        const p = Math.min(1, (now - tw.start) / tw.ms);
        const eased = 1 - Math.pow(1 - p, 3);
        setA(tw.from + (tw.to - tw.from) * eased);
        if (p >= 1) {
          tween.current = null;
          mode.current = "idle";
        }
      }

      if (mode.current === "idle" || mode.current === "drag") {
        lastTick.current = undefined;
        raf.current = 0;
        return;
      }
      raf.current = requestAnimationFrame(tickRef.current);
    };
  }, [setA]);

  const run = useCallback(() => {
    if (!raf.current && tickRef.current) raf.current = requestAnimationFrame(tickRef.current);
  }, []);

  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
    if (reduced) mode.current = "idle";
    else run();
    return () => {
      cancelAnimationFrame(raf.current);
      raf.current = 0; // let run() start a fresh loop on remount (StrictMode mounts twice)
      lastTick.current = undefined;
    };
  }, [reduced, run]);

  const takeOver = () => {
    setTouched(true);
    tween.current = null;
    velocity.current = 0;
  };

  const rotateBy = (delta) => {
    takeOver();
    if (reduced) {
      mode.current = "idle";
      setA(angleRef.current + delta);
      return;
    }
    mode.current = "tween";
    tween.current = {
      from: angleRef.current,
      to: angleRef.current + delta,
      start: performance.now(),
      ms: Math.min(600, 160 + Math.abs(delta) * 4),
    };
    run();
  };

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    takeOver();
    mode.current = "drag";
    const width = rootRef.current?.clientWidth || 400;
    drag.current = {
      x: e.clientX,
      start: angleRef.current,
      degPerPx: 360 / width, // one drag across the image = one full turn
      lastX: e.clientX,
      lastT: performance.now(),
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragging(true);
  };

  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    // Drag left → model turns to show her right side (like spinning a turntable).
    setA(d.start + (d.x - e.clientX) * d.degPerPx);
    const now = performance.now();
    const dt = Math.max(1, now - d.lastT);
    // Velocity in degrees per ~16ms frame, smoothed.
    const v = (((d.lastX - e.clientX) * d.degPerPx) / dt) * 16;
    velocity.current = velocity.current * 0.6 + v * 0.4;
    d.lastX = e.clientX;
    d.lastT = now;
  };

  const endDrag = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    setDragging(false);
    // A pause before release means no fling.
    if (performance.now() - d.lastT > 80) velocity.current = 0;
    if (!reduced && Math.abs(velocity.current) > 0.2) {
      mode.current = "coast";
      run();
    } else {
      mode.current = "idle";
    }
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      rotateBy(KEY_STEP);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      rotateBy(-KEY_STEP);
    } else if (e.key === "Home") {
      e.preventDefault();
      const a = angleRef.current;
      rotateBy(Math.round(a / 360) * 360 - a);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  // Which two frames are on screen, and how far between them we are.
  const pos = wrap(angle) / per;
  const base = Math.floor(pos) % count;
  const next = (base + 1) % count;
  const t = pos - Math.floor(pos);
  // Narrow blend: a clean photo shows for most of each segment.
  const blend = count > 12 ? smoothstep(0.2, 0.8, t) : smoothstep(0.38, 0.62, t);
  const nearest = t < 0.5 ? base : next;
  // A small sideways drift sells the turn while the photos swap.
  const drift = count > 12 ? 0 : 3;

  const degrees = Math.round(wrap(angle)) % 360;

  return (
    <div className="absolute inset-0 select-none">
      <div
        ref={rootRef}
        role="slider"
        tabIndex={0}
        aria-label={`${alt}, 360° view. Drag or use the arrow keys to rotate.`}
        aria-valuemin={0}
        aria-valuemax={359}
        aria-valuenow={degrees}
        aria-valuetext={`${frames[nearest].label}, ${degrees}°`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
        className={`absolute inset-0 touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-inset dark:focus-visible:ring-white ${
          dragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        {frames.map((f, i) => {
          let opacity = 0;
          let shift = 0;
          if (i === base) {
            opacity = 1 - blend;
            shift = -t * drift;
          } else if (i === next) {
            opacity = blend;
            shift = (1 - t) * drift;
          }
          if (base === next && i === base) opacity = 1;
          return (
            <img
              key={`${f.src}-${i}`}
              src={f.src}
              srcSet={f.srcSet}
              sizes="(min-width: 1024px) 55vw, 100vw"
              alt=""
              aria-hidden="true"
              draggable={false}
              decoding="async"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-top will-change-[opacity,transform]"
              style={{
                opacity,
                transform: `translateX(${shift}%)${f.mirrored ? " scaleX(-1)" : ""}`,
              }}
            />
          );
        })}
      </div>

      {/* Exit */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Exit 360° view"
        className="absolute top-3 right-3 z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white text-neutral-800 nc-shadow-lg transition-transform hover:scale-110 active:scale-95 dark:bg-neutral-900 dark:text-neutral-100"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>

      {/* Controls */}
      <div className="absolute inset-x-0 bottom-4 z-10 flex justify-center px-4">
        <div className="flex items-center gap-1 rounded-full bg-white/95 p-1 text-sm text-neutral-900 nc-shadow-lg backdrop-blur dark:bg-neutral-900/95 dark:text-white">
          <button
            type="button"
            onClick={() => rotateBy(-per)}
            aria-label="Rotate left"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m15 6-6 6 6 6" />
            </svg>
          </button>
          <span className="min-w-[124px] px-1 text-center font-medium tabular-nums" aria-hidden="true">
            {touched ? `${frames[nearest].label} · ${degrees}°` : "Drag to rotate"}
          </span>
          <button
            type="button"
            onClick={() => rotateBy(per)}
            aria-label="Rotate right"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m9 6 6 6-6 6" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
