import { useEffect, useRef } from "react";
import type { RigState } from "./rig";

// A slow frame or a tab coming back must not hand the springs a huge step.
const MAX_DT = 1 / 30;

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
  );
}

/** Steps the rig every animation frame and calls `draw`, which writes straight to the DOM so React doesn't re-render
 *  sixty times a second. Still (reduced motion): nothing runs. */
export function useRigFrames(rig: RigState, still: boolean, draw: () => void) {
  const latest = useRef(draw);
  latest.current = draw;

  useEffect(() => {
    if (still) return;
    let frame = 0;
    let last: number | null = null;

    const tick = (now: number) => {
      const dt = last === null ? 1 / 60 : Math.min(MAX_DT, Math.max(0, (now - last) / 1000));
      last = now;
      rig.step(dt);
      latest.current();
      frame = requestAnimationFrame(tick);
    };
    const start = () => {
      if (frame || document.hidden) return;
      last = null;
      frame = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };
    // Hidden, it rests; back, it simply carries on with whatever it was doing, and nothing new plays.
    const onVisibility = () => (document.hidden ? stop() : start());

    document.addEventListener("visibilitychange", onVisibility);
    start();
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }, [rig, still]);
}
