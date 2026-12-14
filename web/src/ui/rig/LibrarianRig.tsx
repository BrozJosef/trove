import { useEffect, useRef, useState } from "react";
import type { ExpressionName } from "./expressions";
import { RigState, stillPaths } from "./rig";
import { prefersReducedMotion, useRigFrames } from "./useRigFrames";

// The Librarian's spectacles, alive: the spring rig (rig.ts) stepped every animation frame. The paths are written
// straight to the DOM through refs, so React doesn't re-render sixty times a second. First paint, and reduced motion
// always, is the still rest pose: the approved glyph.

const REST = stillPaths();
// The board's wrap(): room around the glyph (pad 10) for the moves, the lean of the lettering. It sets the size and
// place on the page only: the biggest moves reach past it (surprise lifts to -26, fetch swings to 122, nod dips to
// 51), so the drawing isn't clipped to it, and each place that shows the rig leaves room around it for them (ROOM).
const VIEW_BOX = "-16 -14 136 68";
/** How far, in the rig's own units, the biggest move reaches past each side of the view box (measured by stepping
 * every expression; `enter`'s drop from above aside, which comes out of the box's top edge by design). */
/** When `enter`'s drop has reached the box (its top passes the box's top at about 0.47s). */
const ENTER_LANDS_MS = 550;
export const ROOM = { top: 12, right: 2.5, bottom: 0, left: 0 };

export function LibrarianRig({
  expression,
  then,
  className,
  label,
  floor = false,
  loop = false,
  pace = 1,
}: {
  expression: ExpressionName;
  /** Who follows a one-shot expression; listening by default (curious holds its pose by default). */
  then?: ExpressionName;
  className?: string;
  label?: string;
  /** Keep every move at or above the resting bottom line, for a label set just under the spectacles. */
  floor?: boolean;
  /** Loop the whole expression, a one-shot included. */
  loop?: boolean;
  /** The timeline's speed: below 1, each loop plays slower. */
  pace?: number;
}) {
  const [still] = useState(prefersReducedMotion);
  // The entrance starts hidden; without this it would show the rest pose for a frame before the drop.
  const [firstOpacity] = useState(() => (expression === "enter" && !still ? 0 : 1));
  // One rig for the component's life, so the springs carry on across expressions.
  const [rig] = useState(() => new RigState());
  rig.floor = floor;
  rig.loopAll = loop;
  rig.pace = pace;
  const groupRef = useRef<SVGGElement>(null);
  const leftRef = useRef<SVGPathElement>(null);
  const rightRef = useRef<SVGPathElement>(null);
  const bridgeRef = useRef<SVGPathElement>(null);

  // The entrance's drop is above the box until it lands (0.5s): only then may the drawing reach past the box.
  const [dropping, setDropping] = useState(expression === "enter" && !still);
  useEffect(() => {
    if (expression !== "enter" || still) {
      setDropping(false);
      return;
    }
    setDropping(true);
    const timer = setTimeout(() => setDropping(false), ENTER_LANDS_MS);
    return () => clearTimeout(timer);
  }, [expression, still]);

  // A new expression starts its timeline over; the springs carry on from where they are.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `then` alone must not restart the timeline (see below)
  useEffect(() => {
    if (!still) rig.play(expression, then);
  }, [rig, expression, still]);

  useEffect(() => {
    if (!still) rig.setThen(then);
  }, [rig, then, still]);

  useRigFrames(rig, still, () => {
    const p = rig.paths();
    leftRef.current?.setAttribute("d", p.left);
    rightRef.current?.setAttribute("d", p.right);
    bridgeRef.current?.setAttribute("d", p.bridge);
    bridgeRef.current?.setAttribute("stroke-width", String(p.bridgeWidth));
    groupRef.current?.setAttribute("opacity", String(rig.opacity));
  });

  return (
    <svg
      className={className}
      // What it was asked to play, for tests and for reading the page.
      data-expression={expression}
      viewBox={VIEW_BOX}
      // The entrance drops in from above the box and is seen only once it reaches it; once it has landed, and for
      // every other move, the drawing shows whole.
      style={dropping ? undefined : { overflow: "visible" }}
      fill="currentColor"
      focusable="false"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {label && <title>{label}</title>}
      <g transform="skewX(-7) translate(2.5 0)">
        <g ref={groupRef} opacity={firstOpacity}>
          <path ref={leftRef} fillRule="evenodd" d={REST.left} />
          <path ref={rightRef} fillRule="evenodd" d={REST.right} />
          <path
            ref={bridgeRef}
            fill="none"
            stroke="currentColor"
            strokeWidth={REST.bridgeWidth}
            d={REST.bridge}
          />
        </g>
      </g>
    </svg>
  );
}
