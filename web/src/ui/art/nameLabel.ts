import { useEffect, useState } from "react";

// The label under a cover's author name (CoverNames, "The label, hugging the name"; approved by Josef 2026-12-10).
// On a few watercolours the name lands on busy paint and blends in; there, and only there, it sits on a flat label in
// the art's own ground (`--art-ground`, the manifest's nameGround). A label is earned by measuring, never by a list.
//
// What is measured is whether a letter loses its edge: for each letter, the paint in a 1.5px ring around it, and the
// share of that ring within 1.5:1 of the ink, where the letter's outline is gone. A name gets a label when its two
// worst letters average more than 22% (CoverNamesTune, 2026-12-13). The first rule (2% of the paint under 2.5:1, or
// an L* spread over 12) also caught names that read well on a gentle tonal sky, such as cream on a dusk city (Josef:
// "a few unnecessary name background blocks"); a soft, even ground at 2.2:1 keeps every edge, a palm frond or a
// skyline under one letter does not. A second test catches a shape running through a letter at mid contrast, such as
// threads, petals or surf: a letter whose ring varies in lightness (L* spread of 10 or more) with more than 17% of it
// within 2:1 of the ink (round 2; Josef wanted sea cliffs, thread and blossom kept). Design calibrated it by eye on 400 covers (docs/design/shelf/handoff-cover-names/).
//
// A book is measured once, in the 176 x 257 shelf book (type and art scale together by --bs), and that answer is
// used at every size, so a name never gains a label in one place and loses it in another. ArtImage decides before it
// shows the cover, so the label never arrives after the art. Anything that fails to measure gets no label.

/** A name's answer: whether it has a label, the label's width in the shelf book's pixels (its widest line), and what
 *  was measured (the two worst letters' lost edge, and the most crossed letter's share), kept for checking the rule. */
type Answer = { on: boolean; width: number; lost?: number; crossed?: number };

const answers = new Map<string, Answer>();
const OFF: Answer = { on: false, width: 0 };

// A letter's edge is lost where the paint around it is within this contrast of the ink.
const EDGE_CONTRAST = 1.5;
// A label when the two worst letters, on average, lose more than this share of their edge.
const LOST_EDGE = 0.22;
// Around each glyph, the ring counted as its edge: 3 device pixels at 2x, 1.5px in the shelf book.
const HALO = 3;
/** A letter crossed by a shape: its ring's lightness spreads by at least this much (L* standard deviation)... */
const CROSSED_SPREAD = 10;
/** ...and more than this share of that ring is within 2:1 of the ink: a coloured shape running through the letter,
 * like a thread, petals or surf, rather than an even ground (CoverNamesTune round 2, Josef 2026-12-13). */
const CROSSED_CONTRAST = 2;
const CROSSED = 0.17;
// The name's padding across, each side, in the shelf book (ui/styles.css, .book-author).
const PAD_X = 4;
// Pixels measured per shelf-book pixel: the art is sampled at 2x, as a shelf cover is drawn on most screens.
const DENSITY = 2;

function channel(value: number): number {
  const v = value / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function luminance(red: number, green: number, blue: number): number {
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
}

function hexLuminance(hex: string): number | null {
  const found = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!found) return null;
  return luminance(
    ...(found.slice(1, 4).map((part) => Number.parseInt(part, 16)) as [number, number, number]),
  );
}

/** Per pixel, the paint's contrast with the ink. */
export function contrasts(pixels: Uint8ClampedArray, inkLuminance: number): Float32Array {
  const ratios = new Float32Array(pixels.length / 4);
  for (let at = 0; at < ratios.length; at++) {
    const index = at * 4;
    const own = luminance(pixels[index] ?? 0, pixels[index + 1] ?? 0, pixels[index + 2] ?? 0);
    ratios[at] = (Math.max(own, inkLuminance) + 0.05) / (Math.min(own, inkLuminance) + 0.05);
  }
  return ratios;
}

/** Per pixel, the paint's CIE L* (0 to 100). */
export function lightnesses(pixels: Uint8ClampedArray): Float32Array {
  const out = new Float32Array(pixels.length / 4);
  for (let at = 0; at < out.length; at++) {
    const index = at * 4;
    const y = luminance(pixels[index] ?? 0, pixels[index + 1] ?? 0, pixels[index + 2] ?? 0);
    out[at] = y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
  }
  return out;
}

/** The average of the two highest shares (one share alone if there is only one). */
export function worstTwo(shares: number[]): number {
  const sorted = [...shares].sort((a, b) => b - a).slice(0, 2);
  return sorted.length ? sorted.reduce((sum, share) => sum + share, 0) / sorted.length : 0;
}

/** The mask grown by `radius` pixels each way (a square, as a max filter of 2r+1). */
function dilate(mask: Uint8Array, width: number, height: number, radius: number): Uint8Array {
  const across = new Uint8Array(mask.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      for (let dx = Math.max(0, x - radius); dx <= Math.min(width - 1, x + radius); dx++)
        across[y * width + dx] = 1;
    }
  }
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!across[y * width + x]) continue;
      for (let dy = Math.max(0, y - radius); dy <= Math.min(height - 1, y + radius); dy++)
        out[dy * width + x] = 1;
    }
  }
  return out;
}

// The shelf book everything is measured in: off screen, unseen, the plain 176 x 257 book whatever size the cover is.
let frame: HTMLElement | null = null;
function shelfFrame(): HTMLElement {
  if (frame?.isConnected) return frame;
  frame = document.createElement("div");
  frame.className = "book";
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none;--bs:1";
  document.body.append(frame);
  return frame;
}

/** Measures one book: its cover's words laid out in the shelf book, the art under the name's letters. The art is its
 *  decoded bitmap: an <img> with a srcset reports a natural size corrected for its density (198 x 288 for a 472 x 688
 *  cover), while drawImage crops in the bitmap's own pixels, so mapping by the <img> sampled the wrong patch (Design,
 *  2026-12-10: Elizabeth Clayborne's name on thread). */
function measure(cover: HTMLElement, image: ImageBitmap, ink: number): Answer {
  const host = shelfFrame();
  const copy = cover.cloneNode(true) as HTMLElement;
  for (const art of copy.querySelectorAll(".book-art")) art.remove();
  copy.removeAttribute("data-name-label");
  const name = copy.querySelector<HTMLElement>(":scope > .book-author");
  if (!name) return OFF;
  name.style.width = "";
  host.replaceChildren(copy);
  try {
    const box = copy.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(name);
    const lines = [...range.getClientRects()].filter((line) => line.width > 0 && line.height > 0);
    if (!lines.length || !box.width || !image.width) return OFF;
    const margin = HALO / DENSITY;
    const left = Math.min(...lines.map((line) => line.left)) - box.left - margin;
    const top = Math.min(...lines.map((line) => line.top)) - box.top - margin;
    const right = Math.max(...lines.map((line) => line.right)) - box.left + margin;
    const bottom = Math.max(...lines.map((line) => line.bottom)) - box.top + margin;
    const widest = Math.max(...lines.map((line) => line.width));

    // The art fills the cover's outer box, cropped as `object-fit: cover` crops it.
    const fill = Math.max(box.width / image.width, box.height / image.height);
    const offsetX = (box.width - image.width * fill) / 2;
    const offsetY = (box.height - image.height * fill) / 2;
    const width = Math.max(1, Math.round((right - left) * DENSITY));
    const height = Math.max(1, Math.round((bottom - top) * DENSITY));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return OFF;
    context.drawImage(
      image,
      (left - offsetX) / fill,
      (top - offsetY) / fill,
      (right - left) / fill,
      (bottom - top) / fill,
      0,
      0,
      width,
      height,
    );
    const paint = context.getImageData(0, 0, width, height).data;

    // The letters themselves: each character drawn where the name's layout put it (a range over that one character,
    // so letter spacing and line breaks are the page's own), in the name's font, then grown by the halo.
    context.clearRect(0, 0, width, height);
    const style = getComputedStyle(name);
    context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    context.fillStyle = "#000";
    context.textBaseline = "alphabetic";
    const upper = style.textTransform === "uppercase";
    const text = name.firstChild;
    if (!text || text.nodeType !== Node.TEXT_NODE) return OFF;
    const characters = text.textContent ?? "";
    const one = document.createRange();
    const placed: { shown: string; x: number; baseline: number }[] = [];
    for (let at = 0; at < characters.length; at++) {
      const character = characters[at] ?? "";
      if (!character.trim()) continue;
      one.setStart(text, at);
      one.setEnd(text, at + 1);
      const rect = one.getBoundingClientRect();
      if (!rect.width) continue;
      const shown = upper ? character.toUpperCase() : character;
      const metrics = context.measureText(shown);
      const x = (rect.left - box.left - left) * DENSITY;
      const baseline = (rect.top - box.top - top) * DENSITY + metrics.fontBoundingBoxAscent;
      context.save();
      context.scale(DENSITY, DENSITY);
      context.fillText(shown, x / DENSITY, baseline / DENSITY);
      context.restore();
      placed.push({ shown, x, baseline });
    }
    const drawn = context.getImageData(0, 0, width, height).data;
    const glyphs = new Uint8Array(width * height);
    // A pixel at least a quarter covered counts as letter.
    for (let at = 0; at < glyphs.length; at++) glyphs[at] = (drawn[at * 4 + 3] ?? 0) > 64 ? 1 : 0;
    const ratios = contrasts(paint, ink);
    const lightness = lightnesses(paint);

    // Each letter on its own: its ring is the letter grown by the halo, less every letter's own strokes.
    const shares: number[] = [];
    let crossed = 0;
    for (const { shown, x, baseline } of placed) {
      context.clearRect(0, 0, width, height);
      context.save();
      context.scale(DENSITY, DENSITY);
      context.fillText(shown, x / DENSITY, baseline / DENSITY);
      context.restore();
      const alone = context.getImageData(0, 0, width, height).data;
      const mask = new Uint8Array(width * height);
      for (let at = 0; at < mask.length; at++) mask[at] = (alone[at * 4 + 3] ?? 0) > 64 ? 1 : 0;
      const ring = dilate(mask, width, height, HALO);
      let count = 0;
      let gone = 0;
      let near = 0;
      let sum = 0;
      let squares = 0;
      for (let at = 0; at < ring.length; at++) {
        if (!ring[at] || glyphs[at]) continue;
        count++;
        const ratio = ratios[at] ?? 21;
        if (ratio < EDGE_CONTRAST) gone++;
        if (ratio < CROSSED_CONTRAST) near++;
        const value = lightness[at] ?? 0;
        sum += value;
        squares += value * value;
      }
      if (!count) continue;
      shares.push(gone / count);
      const mean = sum / count;
      const spread = Math.sqrt(Math.max(0, squares / count - mean * mean));
      if (spread >= CROSSED_SPREAD) crossed = Math.max(crossed, near / count);
    }
    const worst = worstTwo(shares);
    return {
      on: worst > LOST_EDGE || crossed > CROSSED,
      width: Math.ceil(widest + 2 * PAD_X),
      lost: worst,
      crossed,
    };
  } finally {
    host.replaceChildren();
  }
}

/** What was measured for this cover's name, if it has been (for checking the rule against Design's calibration). */
export function measuredName(cover: HTMLElement): Answer | undefined {
  const name = cover.querySelector(":scope > .book-author")?.textContent ?? "";
  const title = cover.querySelector(".book-title")?.textContent ?? "";
  const ground = cover.style.getPropertyValue("--art-ground").trim();
  const ink = cover.style.getPropertyValue("--art-ink").trim();
  return answers.get(`${ground}|${ink}|${title}|${name}`);
}

function show(cover: HTMLElement, name: HTMLElement, answer: Answer) {
  if (answer.on) {
    cover.dataset.nameLabel = "true";
    // The label hugs the name's widest line, not the column; drawn in the shelf book's pixels, it scales with --bs.
    name.style.width = `calc(${answer.width}px * var(--bs, 1))`;
  } else {
    delete cover.dataset.nameLabel;
    name.style.width = "";
  }
}

/** The answer for one cover's words over a picture, measured on the picture's own bitmap; no label if anything fails. */
function measured(cover: HTMLElement, image: HTMLImageElement, inkColour: string): Promise<Answer> {
  const ink = hexLuminance(inkColour);
  if (ink === null || typeof createImageBitmap === "undefined") return Promise.resolve(OFF);
  return createImageBitmap(image).then(
    (bitmap) => {
      try {
        return measure(cover, bitmap, ink);
      } catch {
        return OFF;
      } finally {
        bitmap.close();
      }
    },
    () => OFF,
  );
}

/** Puts the label on the cover this art belongs to, or takes it off. Returns a promise when the answer is still being
 *  measured, so the art can be shown with it; otherwise it has already been applied. */
export function labelName(image: HTMLImageElement): Promise<void> | undefined {
  const cover = image.parentElement;
  if (!cover?.classList.contains("book-cover")) return;
  const name = cover.querySelector<HTMLElement>(":scope > .book-author");
  const ground = cover.style.getPropertyValue("--art-ground").trim();
  const inkColour = cover.style.getPropertyValue("--art-ink").trim();
  // Small and tiny books aren't lettered; covers without a ground (no art data) keep the name as it is.
  if (!name || !ground || !inkColour || cover.closest(".book-sm, .book-xs")) {
    if (name) show(cover, name, OFF);
    return;
  }
  const title = cover.querySelector(".book-title")?.textContent ?? "";
  const key = `${ground}|${inkColour}|${title}|${name.textContent ?? ""}`;
  const known = answers.get(key);
  if (known) {
    show(cover, name, known);
    return;
  }
  // Without fonts (or a browser that can't say) there is nothing to lay the name out in: no label.
  const fonts = typeof document === "undefined" ? undefined : document.fonts;
  if (!fonts || !image.complete || !image.naturalWidth) {
    show(cover, name, OFF);
    return;
  }
  return fonts.ready
    .then(() => answers.get(key) ?? measured(cover, image, inkColour))
    .catch(() => OFF)
    .then((answer) => {
      answers.set(key, answer);
      if (cover.isConnected) show(cover, name, answer);
    });
}

/** The answer for a book, measured afresh when no cover of it has been drawn yet (a reader opened from a link): the
 *  shelf book's lettering built here, over the art's own picture. */
function answerFor(ground: string, ink: string, cover: string, title: string, name: string): Promise<Answer> {
  const key = `${ground}|${ink}|${title}|${name}`;
  const known = answers.get(key);
  if (known) return Promise.resolve(known);
  if (typeof document === "undefined" || !document.fonts || typeof Image === "undefined")
    return Promise.resolve(OFF);
  const image = new Image();
  image.src = cover;
  return Promise.all([image.decode(), document.fonts.ready])
    .then(() => {
      const again = answers.get(key);
      if (again) return again;
      const book = document.createElement("span");
      book.className = "book-cover";
      book.style.setProperty("--art-ink", ink);
      book.style.setProperty("--art-ground", ground);
      const words = document.createElement("span");
      words.className = "book-title";
      words.textContent = title;
      const author = document.createElement("span");
      author.className = "book-author";
      author.textContent = name;
      book.append(words, author);
      return measured(book, image, ink).then((answer) => {
        answers.set(key, answer);
        return answer;
      });
    })
    .catch(() => OFF);
}

/** A book's label, for covers lettered outside a shelf cover's own picture (the readers): its width in the shelf
 *  book's pixels if the name has one, else null. The answer the shelf book got, or one measured the same way. */
export function useNameLabel(
  art: { ink: string; nameGround: string; cover: string },
  title: string,
  name: string,
) {
  const key = `${art.nameGround}|${art.ink}|${title}|${name}`;
  const [found, setFound] = useState<{ key: string; answer: Answer } | null>(null);
  useEffect(() => {
    if (answers.has(key) || (!title && !name)) return;
    let live = true;
    void answerFor(art.nameGround, art.ink, art.cover, title, name).then((answer) => {
      if (live) setFound({ key, answer });
    });
    return () => {
      live = false;
    };
  }, [key, art.nameGround, art.ink, art.cover, title, name]);
  const known = answers.get(key) ?? (found?.key === key ? found.answer : OFF);
  return known.on ? known.width : null;
}
