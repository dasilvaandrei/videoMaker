// Turns an episode scene's elements (people, props, text, arrows, speech
// bubbles) into timed drawing on the 1920×1080 page, and works out when
// each one is drawn so a single pencil can draw them all, in step with
// the narration.

import { getLength, getPointAtLength } from "@remotion/paths";
import { personArt, propArt, type Art, type LocalText, type PersonOpts } from "./catalog.js";
import { color, gen, line, part, place, PENCIL, type Mark, type Piece } from "./sketch.js";

export const W = 1920;
export const H = 1080;

/** One thing drawn in a scene, as written in the episode JSON. */
export interface EpisodeElement extends PersonOpts {
  /** "person", "text", "arrow", "bubble", or a prop name from the catalog. */
  type: string;
  /** Position as a fraction of the page: x across, y down (an object's feet / base, a text's centre). */
  x?: number;
  y?: number;
  scale?: number;
  rotate?: number;
  flip?: boolean;
  color?: string;
  text?: string;
  /** Caption written under a person or prop. */
  label?: string;
  size?: number;
  from?: [number, number];
  to?: [number, number];
  curve?: number;
  kind?: "speech" | "thought";
  /** A phrase from the scene's narration: the element starts drawing as it's spoken. */
  at?: string;
  /** Slide the drawn element somewhere else. */
  move?: { to: [number, number]; at?: string; atSec?: number; seconds?: number };
  /** Filled in by the publish job from the narration's timing. */
  atSec?: number;
}

export interface TimedText extends LocalText {
  start: number;
  end: number;
}

export interface Built {
  pieces: Piece[];
  texts: TimedText[];
  tx: number;
  ty: number;
  sc: number;
  flip: boolean;
  rot: number;
  start: number;
  end: number;
  bob: boolean;
  move?: { tx: number; ty: number; start: number; end: number };
}

/** One pencil action: a path piece or a line of text, in drawing order. */
export interface Action {
  el: number;
  start: number;
  end: number;
  piece?: Piece;
  text?: TimedText;
}

const TEXT_W = 0.44; // Caveat bold: average glyph width / font size
export const textWidth = (t: string, size: number) => t.length * size * TEXT_W;

// ───────────── art for the non-catalog element types ─────────────

function textArt(el: EpisodeElement): Art {
  const size = el.size ?? 72;
  const lines = (el.text ?? "").split("\n");
  const texts: LocalText[] = lines.map((t, i) => ({ text: t, x: 0, y: (i - (lines.length - 1) / 2) * size * 1.1, size, color: color(el.color, PENCIL) }));
  return { marks: [], texts, h: size };
}

function arrowArt(el: EpisodeElement, k: number): Art {
  const [fx, fy] = el.from ?? [0.4, 0.5];
  const [tx, ty] = el.to ?? [0.6, 0.5];
  const dx = (tx - fx) * W;
  const dy = (ty - fy) * H;
  const len = Math.hypot(dx, dy) || 1;
  const bend = (el.curve ?? 0.2) * len;
  const cx = dx / 2 - (dy / len) * bend;
  const cy = dy / 2 + (dx / len) * bend;
  // arrowhead along the curve's end tangent
  const ex = dx - cx;
  const ey = dy - cy;
  const el2 = Math.hypot(ex, ey) || 1;
  const ux = ex / el2;
  const uy = ey / el2;
  const head = 28;
  const a1 = [dx - head * (ux * 0.87 - uy * 0.5), dy - head * (uy * 0.87 + ux * 0.5)];
  const a2 = [dx - head * (ux * 0.87 + uy * 0.5), dy - head * (uy * 0.87 - ux * 0.5)];
  const stroke = color(el.color, PENCIL);
  return {
    marks: [
      ...line(k, (o) => gen.path(`M0 0 Q${cx} ${cy} ${dx} ${dy}`, o), { width: 6, stroke }),
      ...line(k + 5, (o) => gen.path(`M${a1[0]} ${a1[1]} L${dx} ${dy} L${a2[0]} ${a2[1]}`, o), { width: 6, stroke }),
    ],
    texts: [],
    h: 0,
  };
}

function wrap(text: string, max = 22): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (cur && (cur + " " + w).length > max) {
      lines.push(cur);
      cur = w;
    } else cur = cur ? cur + " " + w : w;
  }
  if (cur) lines.push(cur);
  return lines;
}

function bubbleArt(el: EpisodeElement, k: number, cx: number, cy: number): Art {
  const size = el.size ?? 50;
  const lines = wrap(el.text ?? "");
  const longest = Math.max(...lines.map((l) => l.length), 4);
  const w = Math.max(220, textWidth("x".repeat(longest), size) + 90);
  const h = lines.length * size * 1.15 + 60;
  // tail towards `to` (the speaker's mouth), else down-left
  const [tpx, tpy] = el.to ? [el.to[0] * W - cx, el.to[1] * H - cy] : [-w * 0.35, h * 0.95];
  const marks: Mark[] = [];
  if (el.kind === "thought") {
    marks.push(...part(k, (o) => gen.ellipse(0, 0, w, h, o), "#ffffff", { fine: true, gap: 14 }));
    for (let i = 1; i <= 2; i++) {
      const f = 0.55 + i * 0.18;
      marks.push(...line(k + 5 + i, (o) => gen.circle(tpx * f, tpy * f, 26 - i * 7, o), { fine: true }));
    }
  } else {
    const ang = Math.atan2(tpy, tpx);
    const bx = Math.cos(ang) * w * 0.42;
    const by = Math.sin(ang) * h * 0.42;
    const px = -Math.sin(ang) * 26;
    const py = Math.cos(ang) * 26;
    marks.push(...part(k, (o) => gen.polygon([[bx + px, by + py], [tpx, tpy], [bx - px, by - py]], o), "#ffffff", { fine: true, gap: 14 }));
    marks.push(...part(k + 5, (o) => gen.ellipse(0, 0, w, h, o), "#ffffff", { fine: true, gap: 14 }));
  }
  const texts: LocalText[] = lines.map((t, i) => ({ text: t, x: 0, y: (i - (lines.length - 1) / 2) * size * 1.15, size }));
  return { marks, texts, h };
}

// ───────────── building and timing ─────────────

function artFor(el: EpisodeElement, k: number, tx: number, ty: number): Art {
  switch (el.type) {
    case "person":
      return personArt(k, el);
    case "text":
      return textArt(el);
    case "arrow":
      return arrowArt(el, k);
    case "bubble":
      return bubbleArt(el, k, tx, ty);
    default:
      return propArt(el.type, k, el.color, el.text) ?? textArt({ ...el, text: el.text ?? `[${el.type}]` });
  }
}

// ───────────── filling the page ─────────────

/** The page area a scene's drawings should fill: right of the margin, below the heading. */
const FILL = { x0: 0.11 * W, x1: 0.97 * W, y0: 0.15 * H, y1: 0.97 * H };

/** Rough page-space bounding box of one element (rotation ignored). */
function bounds(el: EpisodeElement, k: number): [number, number, number, number] | undefined {
  const tx = (el.type === "arrow" ? (el.from ?? [0.4, 0.5])[0] : el.x ?? 0.5) * W;
  const ty = (el.type === "arrow" ? (el.from ?? [0.4, 0.5])[1] : el.y ?? (el.type === "text" || el.type === "bubble" ? 0.5 : 0.85)) * H;
  const sc = el.type === "arrow" || el.type === "bubble" || el.type === "text" ? 1 : el.scale ?? 1;
  const art = artFor(el, k, tx, ty);
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  const add = (x: number, y: number) => {
    const px = tx + (el.flip ? -x : x) * sc;
    const py = ty + y * sc;
    b = [Math.min(b[0], px), Math.min(b[1], py), Math.max(b[2], px), Math.max(b[3], py)];
  };
  for (const m of art.marks) for (const set of m.drawable.sets) for (const op of set.ops) for (let i = 0; i + 1 < op.data.length; i += 2) add(op.data[i], op.data[i + 1]);
  for (const t of art.texts) {
    const hw = textWidth(t.text, t.size) / 2;
    add(t.x - hw, t.y - t.size / 2);
    add(t.x + hw, t.y + t.size / 2);
  }
  if (el.label) add(0, 44 / sc + 46 / sc);
  return b[0] === Infinity ? undefined : (b as [number, number, number, number]);
}

/**
 * Scenes are often written with small drawings that leave most of the page
 * empty. This grows every person, prop and text in place, a step at a time
 * and all together, stopping each one when it would bump into a neighbour
 * it wasn't already touching or leave the page (it slides back onto the
 * page when it can). Small props may grow the most. Never shrinks anything;
 * arrows and speech bubbles stay as written.
 */
export function fillPage(elements: EpisodeElement[], seed = 1): EpisodeElement[] {
  type Box = [number, number, number, number];
  const PAD = 18;
  const hit = (a: Box, b: Box) => a[0] < b[2] + PAD && b[0] < a[2] + PAD && a[1] < b[3] + PAD && b[1] < a[3] + PAD;
  const grows = (el: EpisodeElement) => el.type !== "arrow" && el.type !== "bubble";
  const items = elements.map((el, i) => {
    const box = el.type === "arrow" ? undefined : bounds(el, seed + i * 1000);
    const ax = (el.x ?? 0.5) * W;
    const ay = (el.y ?? (el.type === "text" ? 0.5 : 0.85)) * H;
    const size = box ? Math.max(box[2] - box[0], box[3] - box[1]) : 0;
    // people and text up to 1.5x; small props until they're about 300 px, at most 2.2x
    const cap = !box || !grows(el) ? 1 : el.type === "person" || el.type === "text" ? 1.5 : Math.min(2.2, Math.max(1.5, 300 / Math.max(1, size)));
    return { el, box, ax, ay, f: 1, dx: 0, dy: 0, cap, done: !box || cap <= 1 };
  });
  const placed = (it: (typeof items)[number], f: number): { b: Box; dx: number; dy: number } => {
    const o = it.box!;
    let b: Box = [it.ax + (o[0] - it.ax) * f, it.ay + (o[1] - it.ay) * f, it.ax + (o[2] - it.ax) * f, it.ay + (o[3] - it.ay) * f];
    // slide back onto the page
    const dx = b[0] < FILL.x0 ? FILL.x0 - b[0] : b[2] > FILL.x1 ? FILL.x1 - b[2] : 0;
    const dy = b[1] < FILL.y0 ? FILL.y0 - b[1] : b[3] > FILL.y1 ? FILL.y1 - b[3] : 0;
    b = [b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy];
    return { b, dx, dy };
  };
  const current = items.map((it) => (it.box ? placed(it, 1).b : undefined));
  const touching = items.map((a, i) => items.map((b, j) => i !== j && !!current[i] && !!current[j] && hit(current[i]!, current[j]!)));
  for (let round = 0; round < 40 && items.some((it) => !it.done); round++) {
    items.forEach((it, i) => {
      if (it.done) return;
      const f = Math.min(it.cap, it.f + 0.04);
      const p = placed(it, f);
      const offPage = p.b[0] < FILL.x0 - 1 || p.b[2] > FILL.x1 + 1 || p.b[1] < FILL.y0 - 1 || p.b[3] > FILL.y1 + 1;
      const bumps = current.some((c, j) => j !== i && c && !touching[i][j] && hit(p.b, c));
      if (offPage || bumps) {
        it.done = true;
        return;
      }
      it.f = f;
      it.dx = p.dx;
      it.dy = p.dy;
      current[i] = p.b;
      if (f >= it.cap) it.done = true;
    });
  }
  return items.map(({ el, f, dx, dy }) => {
    if (f <= 1.001 && !dx && !dy) return el;
    const out: EpisodeElement = { ...el, x: (el.x ?? 0.5) + dx / W, y: (el.y ?? (el.type === "text" ? 0.5 : 0.85)) + dy / H };
    if (el.type === "text") out.size = (el.size ?? 72) * f;
    else out.scale = (el.scale ?? 1) * f;
    return out;
  });
}

const markFrames = (marks: Mark[]) => (marks.length ? Math.min(54, Math.max(20, 10 + marks.length * 2.2)) : 0);
const textFrames = (t: string) => Math.min(48, Math.max(10, 6 + t.length * 1.3));

interface Draft {
  el: EpisodeElement;
  art: Art;
  tx: number;
  ty: number;
  sc: number;
  draw: number;
  write: number[];
}

/**
 * Builds a page's drawing. An element with `atSec` starts when that's
 * spoken (seconds after `from`); the rest are spread out between cues.
 * Drawing runs from `from` to `until`, sped up if there's too much to fit.
 */
export function buildPage(elements: EpisodeElement[], seed: number, from: number, until: number, fps: number): { built: Built[]; actions: Action[] } {
  const drafts: Draft[] = elements.map((el, i) => {
    const tx = (el.type === "arrow" ? (el.from ?? [0.4, 0.5])[0] : el.x ?? 0.5) * W;
    const ty = (el.type === "arrow" ? (el.from ?? [0.4, 0.5])[1] : el.y ?? (el.type === "text" || el.type === "bubble" ? 0.5 : 0.85)) * H;
    const sc = el.type === "arrow" || el.type === "bubble" || el.type === "text" ? 1 : el.scale ?? 1;
    const art = artFor(el, seed + i * 1000, tx, ty);
    if (el.label) art.texts.push({ text: el.label, x: 0, y: 44 / sc, size: 46 / sc });
    return { el, art, tx, ty, sc, draw: markFrames(art.marks), write: art.texts.map((t) => textFrames(t.text)) };
  });

  // when each would like to start
  const cue = elements.map((el) => (el.atSec != null ? from + el.atSec * fps : undefined));
  const desired: number[] = new Array(elements.length);
  let i = 0;
  while (i < elements.length) {
    if (cue[i] != null) {
      desired[i] = cue[i]!;
      i++;
      continue;
    }
    let j = i;
    while (j < elements.length && cue[j] == null) j++;
    const ta = i === 0 ? from : desired[i - 1] + 1;
    const tb = j < elements.length ? cue[j]! : from + (until - from) * 0.8;
    const n = j - i;
    for (let q = 0; q < n; q++) desired[i + q] = ta + ((tb - ta) * (i === 0 ? q : q + 1)) / (i === 0 ? n : n + 1);
    i = j;
  }

  const total = (d: Draft) => d.draw + d.write.reduce((a, b) => a + b, 0);
  const schedule = (speed: number) => {
    const starts: number[] = [];
    // (an element cued before `from`, e.g. drawing under the page turn, may start early)
    let prevEnd = Math.min(from, desired[0] ?? from) - 3;
    drafts.forEach((d, idx) => {
      const s = Math.max(desired[idx], prevEnd + 3);
      starts.push(s);
      prevEnd = s + total(d) * speed;
    });
    return { starts, end: prevEnd };
  };
  let speed = 1;
  let plan = schedule(speed);
  while (plan.end > until && speed > 0.35) {
    speed *= 0.85;
    plan = schedule(speed);
  }

  const built: Built[] = [];
  const actions: Action[] = [];
  drafts.forEach((d, idx) => {
    const start = plan.starts[idx];
    const drawEnd = start + d.draw * speed;
    const pieces = place(d.art.marks, start, drawEnd);
    let t = drawEnd;
    const texts: TimedText[] = d.art.texts.map((tx, n) => {
      const s = t;
      t += d.write[n] * speed;
      return { ...tx, start: s, end: t };
    });
    const el = d.el;
    let move: Built["move"];
    if (el.move) {
      const ms = Math.max(t + 4, el.move.atSec != null ? from + el.move.atSec * fps : t + 10);
      move = { tx: el.move.to[0] * W, ty: el.move.to[1] * H, start: ms, end: ms + (el.move.seconds ?? 1.2) * fps };
    }
    built.push({ pieces, texts, tx: d.tx, ty: d.ty, sc: d.sc, flip: !!el.flip, rot: el.rotate ?? 0, start, end: t, bob: el.type === "person", move });
    pieces.forEach((p) => actions.push({ el: idx, start: p.start, end: p.end, piece: p }));
    texts.forEach((x) => actions.push({ el: idx, start: x.start, end: x.end, text: x }));
  });
  actions.sort((a, b) => a.start - b.start);
  return { built, actions };
}

// ───────────── where things are on a given frame ─────────────

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export function placement(b: Built, frame: number) {
  let tx = b.tx;
  let ty = b.ty;
  if (b.move) {
    const m = ease((frame - b.move.start) / (b.move.end - b.move.start));
    tx += (b.move.tx - b.tx) * m;
    ty += (b.move.ty - b.ty) * m;
  }
  if (b.bob && frame > b.end) ty += Math.sin((frame - b.end) / 9) * 2.5 * b.sc;
  return { tx, ty };
}

export function toPage(b: Built, frame: number, x: number, y: number, flip = b.flip): [number, number] {
  const { tx, ty } = placement(b, frame);
  const lx = (flip ? -x : x) * b.sc;
  const ly = y * b.sc;
  const r = (b.rot * Math.PI) / 180;
  return [tx + lx * Math.cos(r) - ly * Math.sin(r), ty + lx * Math.sin(r) + ly * Math.cos(r)];
}

const lengths = new WeakMap<Piece, number>();
function pointOn(p: Piece, f: number): [number, number] {
  let len = lengths.get(p);
  if (len == null) {
    try {
      len = getLength(p.d);
    } catch {
      len = 0;
    }
    lengths.set(p, len);
  }
  try {
    const pt = getPointAtLength(p.d, Math.max(0, Math.min(1, f)) * len);
    return pt ? [pt.x, pt.y] : [0, 0];
  } catch {
    return [0, 0];
  }
}

function actionPoint(a: Action, b: Built, f: number, frame: number): [number, number] {
  if (a.piece) {
    const [x, y] = pointOn(a.piece, f);
    return toPage(b, frame, x, y);
  }
  // handwriting: along the baseline, bobbing with the letters (text never flips)
  const t = a.text!;
  const w = textWidth(t.text, t.size);
  const px = t.x - w / 2 + w * f;
  const py = t.y + t.size * 0.28 + Math.sin(f * t.text.length * 2.2) * t.size * 0.16;
  return toPage(b, frame, px, py, false);
}

const OFF: [number, number] = [W + 260, H + 160];

/** Where the pencil tip is, and how far it's lifted off the paper (0..1). */
export function pencilAt(built: Built[], actions: Action[], frame: number): { x: number; y: number; lift: number; drawing: boolean } {
  let i = -1;
  for (let n = 0; n < actions.length && actions[n].start <= frame; n++) i = n;
  const cur = i >= 0 ? actions[i] : undefined;
  if (cur && frame < cur.end) {
    const [x, y] = actionPoint(cur, built[cur.el], (frame - cur.start) / Math.max(0.001, cur.end - cur.start), frame);
    return { x, y, lift: 0, drawing: true };
  }
  const next = actions[i + 1];
  const from = cur ? actionPoint(cur, built[cur.el], 1, frame) : OFF;
  const fromT = cur ? cur.end : -40;
  if (!next) {
    const t = ease((frame - fromT - 10) / 22);
    return { x: from[0] + (OFF[0] - from[0]) * t, y: from[1] + (OFF[1] - from[1]) * t, lift: Math.min(1, (frame - fromT) / 6), drawing: false };
  }
  const to = actionPoint(next, built[next.el], 0, frame);
  const gap = next.start - fromT;
  if (gap <= 40) {
    const t = ease((frame - fromT) / gap);
    const lift = Math.sin(Math.PI * Math.min(1, Math.max(0, (frame - fromT) / gap))) * Math.min(1, gap / 8);
    return { x: from[0] + (to[0] - from[0]) * t, y: from[1] + (to[1] - from[1]) * t, lift, drawing: false };
  }
  // a long pause: lift, drift aside a little, come back in time for the next stroke
  const rest: [number, number] = [from[0] + 90, from[1] + 70];
  if (frame < next.start - 16) {
    const t = ease((frame - fromT) / 14);
    return { x: from[0] + (rest[0] - from[0]) * t, y: from[1] + (rest[1] - from[1]) * t + Math.sin(frame / 14) * 3, lift: Math.min(1, (frame - fromT) / 6), drawing: false };
  }
  const t = ease((frame - (next.start - 16)) / 16);
  return { x: rest[0] + (to[0] - rest[0]) * t, y: rest[1] + (to[1] - rest[1]) * t, lift: 1 - ease((frame - (next.start - 6)) / 6), drawing: false };
}
