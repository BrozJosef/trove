import { useEffect, useId, useRef, useState } from "react";
import { RigState, stillPaths } from "../../ui/rig/rig";
import { prefersReducedMotion, useRigFrames } from "../../ui/rig/useRigFrames";
import { LibrarianMark } from "./LibrarianMark";

// The big spectacles of LibrarianMark, reading: the same face, depth and dots, drawn from the live rig's paths (at rest
// they are the mark's own). The shelf's pick band plays it when there is no book to show (docs/design/system.md, "the
// pick band with no book"). Reduced motion gets the still mark.

const REST = stillPaths();
/** A slow loop: the rig's reading lines at half speed. */
const PACE = 0.5;
/** The mark's depth, as steps down and to the right, in its own units (LibrarianMark's offset is 6 by 7). */
const DEPTH = [1, 2, 3, 4, 5, 6].map((k) => ({ x: k, y: (k * 7) / 6 }));
/** The ink line past the face (the front) and past its depth, in the mark's units. */
const FACE_LINE = 6.8;
const DEPTH_LINE = 3.4;

export function ReadingMark() {
  const [still] = useState(prefersReducedMotion);
  return still ? <LibrarianMark /> : <Reading />;
}

function Reading() {
  const id = useId().replace(/:/g, "");
  const [rig] = useState(() => new RigState());
  rig.pace = PACE;
  useEffect(() => rig.play("read"), [rig]);

  const svg = useRef<SVGSVGElement>(null);
  useRigFrames(rig, false, () => {
    const p = rig.paths();
    for (const path of svg.current?.querySelectorAll("[data-lenses]") ?? [])
      path.setAttribute("d", p.left + p.right);
    // The bridge is a stroke, so each line around it is its own, wider one.
    for (const path of svg.current?.querySelectorAll("[data-bridge]") ?? []) {
      path.setAttribute("d", p.bridge);
      path.setAttribute("stroke-width", String(p.bridgeWidth + Number(path.getAttribute("data-bridge"))));
    }
  });

  /** The whole glyph in one paint: the lenses filled, the bridge stroked `line` wider than itself. */
  const glyph = (paint: string, line = 0) => (
    <>
      <path
        data-lenses
        d={REST.left + REST.right}
        fill={paint}
        fillRule="evenodd"
        {...(line > 0 && { stroke: paint, strokeWidth: line, strokeLinejoin: "round" })}
      />
      <path
        data-bridge={line}
        d={REST.bridge}
        fill="none"
        stroke={paint}
        strokeWidth={REST.bridgeWidth + line}
      />
    </>
  );
  const at = ({ x, y }: { x: number; y: number }) => `translate(${x} ${y})`;

  return (
    <svg
      ref={svg}
      className="librarian-mark"
      viewBox="-4 22 130 76"
      aria-hidden="true"
      // The sweep and the depth reach just past the still mark's box.
      style={{ overflow: "visible" }}
    >
      <defs>
        <pattern id={`${id}-dots`} width="6" height="6" patternUnits="userSpaceOnUse">
          <circle cx="3.0" cy="3.0" r="1.5" fill="var(--mk-ink)" />
        </pattern>
        <linearGradient id={`${id}-fade`} x1="0" y1="0" x2="0" y2="1">
          <stop offset=".38" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <mask id={`${id}-mask`}>
          {/* LibrarianMark's fade, moved up by the 30 the rig's glyph sits above the mark's. */}
          <rect x="-14" y="-44" width="144" height="140" fill={`url(#${id}-fade)`} />
        </mask>
      </defs>
      <g transform="skewX(-7) translate(12 30)">
        {/* The depth: every step's line first, then every step's face, so only the outline of the whole stays. */}
        {DEPTH.map((step) => (
          <g key={step.x} transform={at(step)}>
            {glyph("var(--mk-ink)", DEPTH_LINE)}
          </g>
        ))}
        {DEPTH.map((step) => (
          <g key={step.x} transform={at(step)}>
            {glyph("var(--mk-face)")}
          </g>
        ))}
        {glyph("var(--mk-ink)", FACE_LINE)}
        {glyph("var(--mk-face)")}
        <g mask={`url(#${id}-mask)`}>{glyph(`url(#${id}-dots)`)}</g>
      </g>
    </svg>
  );
}
