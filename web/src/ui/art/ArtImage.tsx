import { useLayoutEffect, useRef, useState } from "react";
import { labelName } from "./nameLabel";

// Pictures that have arrived once this visit. Coming back to a page, its covers are in the browser's cache but a new
// <img> may not say `complete` until it has decoded them again; one already seen is shown from its first frame
// rather than hidden for one.
// Kept by the set of copies an <img> chooses from: the full cover having arrived says nothing of the shelf's smaller
// copy, which stood blank on the shelf when the recommended book had the same art.
const arrivedOnce = new Set<string>();
// Pictures decoded ahead and held (bookArt's loadArt): a new <img> of one draws it on its first frame, decoded on
// the spot from what's held; left to decode as it pleases, it painted blank for that frame (the book screen taking
// over from the review, Josef 2026-12-10).
const decodedAhead = new Set<string>();

/** A picture already fetched and decoded (bookArt's loadArt): shown from its first frame wherever it next appears,
 *  rather than hidden for the frame its new <img> takes to say `complete` (that frame showed white). */
export function markArrived(src: string): void {
  if (!src) return;
  arrivedOnce.add(src);
  decodedAhead.add(src);
}

/** A book's picture, kept hidden until it has fully arrived: on a slow connection it then appears whole instead
 *  of being drawn in strip by strip over the cover or page. One that fails shows nothing, as before. */
export function ArtImage({
  className,
  src,
  srcSet,
  sizes,
  fetchPriority,
  sync,
}: {
  className: string;
  src: string;
  /** Smaller copies for small places (a shelf's cover), chosen by the browser from `sizes`. */
  srcSet?: string;
  sizes?: string;
  /** "high" for the one picture a screen is waiting on, so it isn't queued behind the rest. */
  fetchPriority?: "high";
  /** Decode on the main thread before the first paint, for a picture that mounts mid-animation (a turning leaf's
   *  strips): an async decode there paints the strip blank for a frame, as a vertical band. */
  sync?: boolean;
}) {
  const image = useRef<HTMLImageElement>(null);
  const key = srcSet ?? src;
  const [arrived, setArrived] = useState<string | null>(() => (arrivedOnce.has(key) ? key : null));
  const arrive = () => {
    arrivedOnce.add(key);
    setArrived(key);
  };
  // A cover's name gets its label, if it needs one (nameLabel.ts), before the art is shown, so the two appear
  // together.
  const settle = (element: HTMLImageElement) => {
    const waiting = labelName(element);
    if (waiting) void waiting.then(arrive);
    else arrive();
  };
  // Before paint: a picture already in the cache never shows hidden, even for a frame. Once shown, every render asks
  // again (from memory, unless the title or name has changed).
  useLayoutEffect(() => {
    const element = image.current;
    if (!element) return;
    if (arrived === key || arrivedOnce.has(key)) {
      labelName(element);
      if (arrived !== key) setArrived(key);
    } else if (element.complete) settle(element);
  });
  return (
    <img
      ref={image}
      className={className}
      src={src}
      srcSet={srcSet}
      sizes={sizes}
      fetchPriority={fetchPriority}
      decoding={sync || decodedAhead.has(src) ? "sync" : undefined}
      alt=""
      draggable={false}
      data-pending={arrived === key || arrivedOnce.has(key) ? undefined : "true"}
      onLoad={(event) => settle(event.currentTarget)}
      onError={() => setArrived(key)}
    />
  );
}
