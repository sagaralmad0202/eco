import { useEffect, useRef, useState } from "react";

/**
 * Free-rotate 3D viewer for a product model (.glb / .gltf), built on Google's
 * <model-viewer>. Drag to rotate in any direction, + / − to zoom, reset to go
 * back to the front. The library (~1 MB with three.js) is only downloaded when
 * a shopper opens the 3D view.
 *
 * Mouse-wheel zoom is off on purpose: it would trap page scrolling while the
 * pointer is over the product. Zoom uses the buttons instead.
 */
let loader;
const loadModelViewer = () => (loader ??= import("@google/model-viewer"));

export default function Viewer3D({ src, poster, alt, onClose, onError }) {
  const ref = useRef(null);
  const [ready, setReady] = useState(false);
  const [libLoaded, setLibLoaded] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let alive = true;
    loadModelViewer()
      .then(() => alive && setLibLoaded(true))
      .catch((err) => {
        console.error("Could not load the 3D viewer:", err);
        if (alive) onError?.();
      });
    return () => {
      alive = false;
    };
  }, [onError]);

  useEffect(() => {
    const mv = ref.current;
    if (!mv || !libLoaded) return undefined;
    const onLoad = () => setReady(true);
    const onFail = (e) => {
      console.error("Could not load 3D model:", src, e?.detail);
      onError?.();
    };
    const onProgress = (e) => setProgress(e.detail?.totalProgress ?? 0);
    mv.addEventListener("load", onLoad);
    mv.addEventListener("error", onFail);
    mv.addEventListener("progress", onProgress);
    return () => {
      mv.removeEventListener("load", onLoad);
      mv.removeEventListener("error", onFail);
      mv.removeEventListener("progress", onProgress);
    };
  }, [libLoaded, src, onError]);

  // zoom() is a no-op while disable-zoom is set, so zoom by narrowing the
  // field of view directly. The default 25° minimum leaves almost no room from
  // the 30° start, hence min-field-of-view="10deg" below.
  const zoom = (steps) => {
    const mv = ref.current;
    if (!mv?.getFieldOfView) return;
    const next = Math.min(45, Math.max(10, mv.getFieldOfView() * Math.pow(0.8, steps)));
    mv.fieldOfView = `${next}deg`;
  };
  const reset = () => {
    const mv = ref.current;
    if (!mv) return;
    mv.cameraOrbit = "0deg 75deg auto";
    mv.fieldOfView = "auto";
    mv.resetTurntableRotation?.(0);
  };

  const btn =
    "flex h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-neutral-100 disabled:opacity-40 dark:hover:bg-neutral-800";
  const icon = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };

  return (
    <div className="absolute inset-0">
      {libLoaded ? (
        <model-viewer
          ref={ref}
          src={src}
          poster={poster}
          alt={`${alt}, 3D model. Drag to rotate.`}
          camera-controls=""
          disable-zoom=""
          auto-rotate=""
          auto-rotate-delay="0"
          rotation-per-second="20deg"
          interaction-prompt="none"
          touch-action="pan-y"
          camera-orbit="0deg 75deg auto"
          min-field-of-view="10deg"
          max-field-of-view="45deg"
          min-camera-orbit="auto 20deg auto"
          max-camera-orbit="auto 160deg auto"
          shadow-intensity="1"
          shadow-softness="0.8"
          exposure="1"
          environment-image="neutral"
          interpolation-decay="120"
          style={{ width: "100%", height: "100%", background: "transparent", "--poster-color": "transparent" }}
        />
      ) : poster ? (
        <img src={poster} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover object-top" />
      ) : null}

      {!ready ? (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-center">
          <div className="flex items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-sm font-medium text-neutral-900 nc-shadow-lg dark:bg-neutral-900/95 dark:text-white" role="status">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-900 dark:border-neutral-600 dark:border-t-white" aria-hidden="true" />
            Loading 3D{progress > 0 && progress < 1 ? ` · ${Math.round(progress * 100)}%` : "…"}
          </div>
        </div>
      ) : null}

      {/* Exit */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Exit 3D view"
        className="absolute top-3 right-3 z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white text-neutral-800 nc-shadow-lg transition-transform hover:scale-110 active:scale-95 dark:bg-neutral-900 dark:text-neutral-100"
      >
        <svg {...icon}>
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>

      {/* Controls */}
      <div className="absolute inset-x-0 bottom-4 z-10 flex justify-center px-4">
        <div className="flex items-center gap-1 rounded-full bg-white/95 p-1 text-sm text-neutral-900 nc-shadow-lg backdrop-blur dark:bg-neutral-900/95 dark:text-white">
          <button type="button" onClick={() => zoom(-1)} disabled={!ready} aria-label="Zoom out" className={btn}>
            <svg {...icon}>
              <path d="M5 12h14" />
            </svg>
          </button>
          <span className="px-2 font-medium" aria-hidden="true">
            Drag to rotate
          </span>
          <button type="button" onClick={() => zoom(1)} disabled={!ready} aria-label="Zoom in" className={btn}>
            <svg {...icon}>
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
          <span className="mx-1 h-5 w-px bg-neutral-200 dark:bg-neutral-700" aria-hidden="true" />
          <button type="button" onClick={reset} disabled={!ready} aria-label="Reset view" className={btn}>
            <svg {...icon}>
              <path d="M3 12a9 9 0 1 0 3-6.7" />
              <path d="M3 4v5h5" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
