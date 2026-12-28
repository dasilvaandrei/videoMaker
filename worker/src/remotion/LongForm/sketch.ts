// Core of the long-form pencil drawings: roughjs strokes in local
// coordinates ("marks"), placed on the page and timed into "pieces" that
// draw themselves one after another (so a single pencil can draw them).
//
// A mark's coordinates are local to its element: (0, 0) is the element's
// bottom-centre (where it stands on the page) and y grows downwards, so
// most things are drawn at negative y.

import type { Drawable, Options } from "roughjs/bin/core.js";
import { gen, PENCIL } from "../ArtistHistory/sketchKit.js";

export { gen, PENCIL };

/** Named colors an episode may use (or any #rrggbb). */
export const COLORS: Record<string, string> = {
  red: "#d94434",
  blue: "#3a78d6",
  navy: "#2c3e70",
  green: "#3d9a4b",
  yellow: "#f0bd26",
  orange: "#ef7d23",
  purple: "#8a4fc9",
  pink: "#ef79a8",
  black: "#2b2b2b",
  white: "#f6f2e6",
  gray: "#8a8a8a",
  brown: "#8b5a2b",
  gold: "#d4a017",
  teal: "#2a9d8f",
  tan: "#d8b98a",
  silver: "#b8bcc4",
};

export const SKIN: Record<string, string> = {
  light: "#f3cfac",
  tan: "#dca877",
  brown: "#a86f45",
  dark: "#6e4528",
};

export const color = (c: string | undefined, fallback: string): string => {
  const v = c || fallback;
  if (/^#[0-9a-f]{6}$/i.test(v)) return v;
  return COLORS[v] ?? COLORS[fallback] ?? fallback;
};

/** One roughjs drawable plus its share of the element's drawing time. */
export interface Mark {
  drawable: Drawable;
  w: number;
  under?: boolean;
}

export const outline = (seed: number, extra: Options = {}): Options => ({
  seed,
  stroke: PENCIL,
  strokeWidth: 4,
  roughness: 1.2,
  bowing: 1,
  ...extra,
});
export const fine = (seed: number, extra: Options = {}): Options =>
  outline(seed, { strokeWidth: 3, roughness: 0.6, bowing: 0.5, ...extra });

type Geo = (o: Options) => Drawable;

/** A light, nearly opaque version of a color: the wash under the hatching. */
export function tint(hex: string, amount = 0.5): string {
  const n = parseInt(hex.slice(1, 7), 16);
  const mix = (c: number, p: number) => Math.round(c + (p - c) * amount);
  const r = mix((n >> 16) & 255, 0xfb), g = mix((n >> 8) & 255, 0xf8), b = mix(n & 255, 0xef);
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1) + "f0";
}

export interface PartOptions {
  fine?: boolean;
  width?: number;
  gap?: number;
  angle?: number;
}

/**
 * A pencil outline then, if colored, a light wash and colored-pencil
 * hatching on top, the way you'd color a drawing in.
 */
export function part(seed: number, geo: Geo, fill?: string, o: PartOptions = {}): Mark[] {
  const base = o.fine ? fine(seed) : outline(seed);
  if (o.width) base.strokeWidth = o.width;
  const marks: Mark[] = [{ drawable: geo(base), w: 1 }];
  if (fill) {
    marks.push({ drawable: geo({ seed: seed + 1, stroke: "none", fill: tint(fill), fillStyle: "solid", roughness: 0.8 }), w: 0.3, under: true });
    marks.push({
      drawable: geo({
        seed: seed + 2,
        stroke: "none",
        fill,
        fillStyle: "hachure",
        hachureGap: o.gap ?? 9,
        fillWeight: 2.4,
        hachureAngle: o.angle ?? -41,
        roughness: 1,
      }),
      w: 1,
      under: true,
    });
  }
  return marks;
}

/** A small solid dark shape (pupils, shoes, sunglasses), drawn quickly. */
export function solid(seed: number, geo: Geo, fill = PENCIL): Mark[] {
  return [{ drawable: geo({ seed, stroke: PENCIL, strokeWidth: 2, fill, fillStyle: "solid", roughness: 0.4 }), w: 0.4 }];
}

/** A plain line or curve. */
export function line(seed: number, geo: Geo, o: { width?: number; stroke?: string; fine?: boolean } = {}): Mark[] {
  const base = o.fine ? fine(seed) : outline(seed);
  if (o.width) base.strokeWidth = o.width;
  if (o.stroke) base.stroke = o.stroke;
  return [{ drawable: geo(base), w: 0.5 }];
}

/** Rotates (degrees), scales, then moves marks drawn at their own origin. */
export const xform = (marks: Mark[], t: { dx?: number; dy?: number; s?: number; rot?: number; flip?: boolean }): Mark[] => {
  const { dx = 0, dy = 0, s = 1, rot = 0, flip = false } = t;
  const c = Math.cos((rot * Math.PI) / 180);
  const n = Math.sin((rot * Math.PI) / 180);
  return marks.map((m) => ({
    ...m,
    drawable: {
      ...m.drawable,
      sets: m.drawable.sets.map((set) => ({
        ...set,
        ops: set.ops.map((op) => {
          const data = op.data.slice();
          for (let i = 0; i + 1 < data.length; i += 2) {
            const x = flip ? -data[i] : data[i];
            const y = data[i + 1];
            data[i] = (x * c - y * n) * s + dx;
            data[i + 1] = (x * n + y * c) * s + dy;
          }
          return { ...op, data };
        }),
      })),
    },
  }));
};

/** A timed sub-path of an element, in the element's local coordinates. */
export interface Piece {
  d: string;
  stroke: string;
  strokeWidth: number;
  fill?: string;
  start: number;
  end: number;
}

/**
 * Spreads an element's marks over [start, end] frames, in drawing order.
 * An `under` mark (a part's color wash) is drawn after its outline but sits
 * beneath it on the page, so the outline stays crisp.
 */
export function place(marks: Mark[], start: number, end: number): Piece[] {
  const total = marks.reduce((a, m) => a + m.w, 0) || 1;
  const pieces: Piece[] = [];
  let t = start;
  let prevAt = 0;
  for (const m of marks) {
    const span = ((end - start) * m.w) / total;
    const paths = gen.toPaths(m.drawable);
    const each = span / Math.max(1, paths.length);
    const mine: Piece[] = paths.map((p, i) => ({
      d: p.d,
      stroke: p.stroke,
      strokeWidth: p.strokeWidth,
      fill: p.fill && p.fill !== "none" ? p.fill : undefined,
      start: t + i * each,
      end: t + (i + 1) * each,
    }));
    // under marks stack in order beneath the last outline
    const at = m.under ? prevAt : pieces.length;
    pieces.splice(at, 0, ...mine);
    prevAt = m.under ? at + mine.length : at;
    t += span;
  }
  return pieces;
}
