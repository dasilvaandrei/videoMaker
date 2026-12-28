// The long-form drawing catalog: an Oversimplified-style person and the
// props an episode's scenes are built from. Every drawing is in local
// coordinates with (0, 0) at its bottom-centre and y growing down, at its
// natural size (a person is ~450 px tall on the 1920×1080 page).
//
// worker/longform/catalog.json lists these names for the episode writer;
// keep the two in sync (check.mjs reads that file).

import type { Options } from "roughjs/bin/core.js";
import { color, gen, line, part, PENCIL, SKIN, solid, xform, type Mark } from "./sketch.js";

export interface LocalText {
  text: string;
  x: number;
  y: number;
  size: number;
  color?: string;
  rotate?: number;
}

export interface Art {
  marks: Mark[];
  texts: LocalText[];
  /** Natural height, for laying out captions under it. */
  h: number;
  /** Where a person's hand holds it, and how big it is when held. */
  grip?: [number, number];
  holdScale?: number;
}

type O = Options;
const P = (d: string) => (o: O) => gen.path(d, o);
const R = (x: number, y: number, w: number, h: number) => (o: O) => gen.rectangle(x, y, w, h, o);
const E = (x: number, y: number, w: number, h: number) => (o: O) => gen.ellipse(x, y, w, h, o);
const C = (x: number, y: number, d: number) => (o: O) => gen.circle(x, y, d, o);
const L = (x1: number, y1: number, x2: number, y2: number) => (o: O) => gen.line(x1, y1, x2, y2, o);
const G = (pts: [number, number][]) => (o: O) => gen.polygon(pts, o);

const art = (marks: Mark[], h: number, extra: Partial<Art> = {}): Art => ({ marks, texts: [], h, ...extra });

// Several rectangles as one path (window grids), so they draw as one stroke.
const rects = (cells: [number, number, number, number][]) => cells.map(([x, y, w, h]) => `M${x} ${y} h${w} v${h} h${-w} Z`).join(" ");
const grid = (x0: number, y0: number, cols: number, rows: number, w: number, h: number, gx: number, gy: number) => {
  const cells: [number, number, number, number][] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push([x0 + c * (w + gx), y0 + r * (h + gy), w, h]);
  return rects(cells);
};

const starPts = (cx: number, cy: number, ro: number, ri: number): [number, number][] =>
  Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? ri : ro;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });

const ring = (cx: number, cy: number, r: number) => `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;

// ─────────────────────────────── props ───────────────────────────────

type PropFn = (k: number, c?: string, text?: string) => Art;

const PROPS: Record<string, PropFn> = {
  microphone: (k, c) =>
    art(
      [
        ...part(k, P("M-11 0 L11 0 L17 -100 L-17 -100 Z"), color(c, "black"), { fine: true }),
        ...part(k + 10, C(0, -132, 72), "#b8bcc4", { fine: true, gap: 6 }),
        ...line(k + 20, P("M-28 -150 L28 -116 M-28 -116 L28 -150 M-34 -132 L34 -132"), { fine: true, width: 2 }),
      ],
      175,
      { grip: [0, -40], holdScale: 0.55 }
    ),
  micstand: (k, c) =>
    art(
      [
        ...part(k, E(0, -8, 150, 22), color(c, "black"), { fine: true }),
        ...line(k + 10, L(0, -10, 0, -330), { width: 6 }),
        ...part(k + 20, P("M-9 -330 L9 -330 L14 -400 L-14 -400 Z"), color(c, "black"), { fine: true }),
        ...part(k + 30, C(0, -425, 56), "#b8bcc4", { fine: true, gap: 6 }),
      ],
      455
    ),
  guitar: (k, c) =>
    art(
      [
        ...part(
          k,
          P("M0 -10 C-82 -10 -88 -92 -54 -122 C-68 -152 -62 -212 0 -214 C62 -212 68 -152 54 -122 C88 -92 82 -10 0 -10 Z"),
          color(c, "orange")
        ),
        ...solid(k + 10, C(0, -126, 44)),
        ...solid(k + 20, R(-24, -62, 48, 10)),
        ...part(k + 30, R(-11, -345, 22, 135), color(undefined, "brown"), { fine: true }),
        ...solid(k + 40, P("M-15 -345 L-19 -392 L19 -392 L15 -345 Z")),
        ...line(k + 50, P("M-5 -60 L-5 -390 M0 -60 L0 -390 M5 -60 L5 -390"), { fine: true, width: 1.4 }),
      ],
      395,
      { grip: [0, -150], holdScale: 0.75 }
    ),
  keyboard: (k, c) =>
    art(
      [
        ...line(k, P("M-120 0 L110 -150 M120 0 L-110 -150"), { width: 6 }),
        ...part(k + 10, R(-175, -215, 350, 70), color(c, "black")),
        ...part(k + 20, R(-160, -180, 320, 32), "#f6f2e6", { fine: true }),
        ...line(k + 30, P(Array.from({ length: 15 }, (_, i) => `M${-140 + i * 20} -180 L${-140 + i * 20} -148`).join(" ")), { fine: true, width: 1.6 }),
        ...solid(k + 40, P([0, 1, 3, 4, 5, 7, 8, 10, 11, 12].map((i) => `M${-147 + i * 20} -180 h12 v19 h-12 Z`).join(" "))),
      ],
      215
    ),
  drums: (k, c) =>
    art(
      [
        ...line(k, L(-150, 0, -150, -250), { width: 5 }),
        ...part(k + 10, E(-150, -252, 120, 18), color(undefined, "gold"), { fine: true }),
        ...part(k + 20, C(0, -105, 200), color(c, "red")),
        ...part(k + 30, C(0, -105, 130), "#f6f2e6", { fine: true }),
        ...part(k + 40, R(100, -190, 90, 44), "#b8bcc4", { fine: true }),
        ...line(k + 50, P("M145 -146 L130 0 M145 -146 L165 0"), { width: 4 }),
        ...line(k + 60, P("M70 -230 L130 -196 M90 -240 L150 -200"), { width: 5 }),
      ],
      270
    ),
  vinyl: (k, c) =>
    art(
      [
        ...part(k, C(0, -100, 200), color(undefined, "black"), { gap: 6 }),
        ...line(k + 10, C(0, -100, 160), { fine: true, width: 1.5, stroke: "#777" }),
        ...line(k + 20, C(0, -100, 122), { fine: true, width: 1.5, stroke: "#777" }),
        ...part(k + 30, C(0, -100, 66), color(c, "red"), { fine: true }),
        ...solid(k + 40, C(0, -100, 9)),
      ],
      200,
      { grip: [-90, -100], holdScale: 0.5 }
    ),
  goldrecord: (k, c) =>
    art(
      [
        ...part(k, R(-120, -300, 240, 300), color(undefined, "black"), { gap: 12 }),
        ...part(k + 10, R(-100, -280, 200, 200), "#f6f2e6", { fine: true }),
        ...part(k + 20, C(0, -180, 170), color(c, "gold"), { gap: 6 }),
        ...part(k + 30, C(0, -180, 56), color(undefined, "red"), { fine: true }),
        ...part(k + 40, R(-80, -60, 160, 34), color(c, "gold"), { fine: true }),
      ],
      300,
      { grip: [0, -150], holdScale: 0.45 }
    ),
  cd: (k, c) =>
    art(
      [
        ...part(k, C(0, -90, 180), color(c, "silver"), { gap: 7 }),
        ...line(k + 10, P("M-60 -120 Q-30 -150 10 -150"), { width: 5, stroke: "#e87fb5" }),
        ...line(k + 20, P("M-52 -110 Q-24 -136 12 -138"), { width: 5, stroke: "#7fc6e8" }),
        ...part(k + 30, C(0, -90, 34), "#fbf8ef", { fine: true }),
      ],
      180,
      { grip: [-80, -90], holdScale: 0.5 }
    ),
  cassette: (k, c) =>
    art(
      [
        ...part(k, R(-115, -140, 230, 140), color(c, "orange")),
        ...part(k + 10, R(-88, -126, 176, 66), "#f6f2e6", { fine: true }),
        ...line(k + 20, C(-45, -90, 40), { fine: true }),
        ...line(k + 30, C(45, -90, 40), { fine: true }),
        ...solid(k + 40, P(ring(-45, -90, 10) + " " + ring(45, -90, 10))),
        ...line(k + 50, P("M-60 -40 L60 -40 L70 -10 L-70 -10 Z"), { fine: true }),
      ],
      140,
      { grip: [0, -70], holdScale: 0.45 }
    ),
  phone: (k, c) =>
    art(
      [
        ...part(k, P("M-42 0 Q-48 0 -48 -8 L-48 -162 Q-48 -172 -38 -172 L38 -172 Q48 -172 48 -162 L48 -8 Q48 0 38 0 Z"), color(c, "black"), { fine: true }),
        ...part(k + 10, R(-38, -158, 76, 132), "#9cc8ef", { fine: true }),
        ...line(k + 20, C(0, -13, 12), { fine: true }),
      ],
      172,
      { grip: [0, -60], holdScale: 0.55 }
    ),
  laptop: (k, c) =>
    art(
      [
        ...part(k, R(-130, -200, 260, 162), color(c, "gray")),
        ...part(k + 10, R(-114, -186, 228, 134), "#9cc8ef", { fine: true }),
        ...part(k + 20, P("M-150 -38 L150 -38 L172 0 L-172 0 Z"), color(undefined, "silver")),
      ],
      200
    ),
  headphones: (k, c) =>
    art(
      [
        ...line(k, P("M-80 -60 C-92 -205 92 -205 80 -60"), { width: 10 }),
        ...part(k + 10, R(-104, -100, 38, 84), color(c, "red"), { fine: true }),
        ...part(k + 20, R(66, -100, 38, 84), color(c, "red"), { fine: true }),
      ],
      185,
      { grip: [0, -170], holdScale: 0.5 }
    ),
  speaker: (k, c) =>
    art(
      [
        ...part(k, R(-80, -280, 160, 280), color(c, "black"), { gap: 12 }),
        ...part(k + 10, C(0, -90, 112), color(undefined, "gray"), { fine: true }),
        ...solid(k + 20, C(0, -90, 34)),
        ...part(k + 30, C(0, -210, 58), color(undefined, "gray"), { fine: true }),
      ],
      280
    ),
  money: (k, c) => ({
    ...art(
      [
        ...part(k, R(-105, -100, 210, 100), color(c, "green"), { gap: 10 }),
        ...line(k + 10, R(-92, -88, 184, 76), { fine: true, width: 2 }),
        ...part(k + 20, C(0, -50, 58), "#cfe8c8", { fine: true }),
      ],
      100,
      { grip: [-80, -50], holdScale: 0.5 }
    ),
    texts: [{ text: "$", x: 0, y: -28, size: 52, color: "#1f5c2a" }],
  }),
  moneybag: (k, c) => ({
    ...art(
      [
        ...part(k, P("M-32 -200 C-112 -152 -122 -10 0 -6 C122 -10 112 -152 32 -200 Z"), color(c, "tan")),
        ...part(k + 10, P("M-42 -212 L42 -212 L30 -196 L-30 -196 Z"), color(undefined, "brown"), { fine: true }),
        ...line(k + 20, P("M-30 -212 L-52 -246 L-12 -228 L0 -252 L12 -228 L52 -246 L30 -212"), { fine: true }),
      ],
      250,
      { grip: [0, -206], holdScale: 0.5 }
    ),
    texts: [{ text: "$", x: 0, y: -50, size: 100, color: "#1f5c2a" }],
  }),
  trophy: (k, c) =>
    art(
      [
        ...line(k, P("M-68 -232 C-122 -232 -112 -160 -52 -150 M68 -232 C122 -232 112 -160 52 -150"), { width: 6 }),
        ...part(k + 10, P("M-72 -252 L72 -252 C72 -150 42 -120 0 -116 C-42 -120 -72 -150 -72 -252 Z"), color(c, "gold")),
        ...part(k + 20, R(-12, -118, 24, 52), color(c, "gold"), { fine: true }),
        ...part(k + 30, R(-60, -68, 120, 30), color(c, "gold"), { fine: true }),
        ...part(k + 40, R(-76, -38, 152, 38), color(undefined, "brown"), { fine: true }),
      ],
      252,
      { grip: [0, -90], holdScale: 0.5 }
    ),
  gramophone: (k, c) =>
    art(
      [
        ...part(k, R(-70, -60, 140, 60), color(undefined, "brown")),
        ...line(k + 10, P("M20 -60 L20 -110 L-10 -130"), { width: 6 }),
        ...part(k + 20, P("M-10 -130 C-40 -170 -70 -230 -90 -300 C-30 -306 40 -288 84 -258 C40 -222 6 -170 -10 -130 Z"), color(c, "gold")),
        ...line(k + 30, E(-3, -280, 70, 26), { fine: true }),
      ],
      305,
      { grip: [0, -30], holdScale: 0.45 }
    ),
  star: (k, c) => art(part(k, G(starPts(0, -100, 100, 42)), color(c, "yellow")), 200, { grip: [0, -20], holdScale: 0.4 }),
  heart: (k, c) =>
    art(
      part(k, P("M0 -10 C-122 -92 -102 -192 -40 -182 C-15 -178 0 -152 0 -142 C0 -152 15 -178 40 -182 C102 -192 122 -92 0 -10 Z"), color(c, "red")),
      185,
      { grip: [0, -20], holdScale: 0.4 }
    ),
  crown: (k, c) =>
    art(
      [
        ...part(k, P("M-100 0 L-104 -104 L-55 -62 L0 -134 L55 -62 L104 -104 L100 0 Z"), color(c, "gold")),
        ...line(k + 10, P("M-100 -24 L100 -24"), { fine: true }),
        ...part(k + 20, C(0, -48, 24), color(undefined, "red"), { fine: true }),
        ...part(k + 30, C(-56, -44, 18), color(undefined, "blue"), { fine: true }),
        ...part(k + 40, C(56, -44, 18), color(undefined, "blue"), { fine: true }),
      ],
      134,
      { grip: [0, -10], holdScale: 0.45 }
    ),
  car: (k, c) =>
    art(
      [
        ...part(k, P("M-172 -36 L-172 -80 C-162 -96 -122 -100 -100 -102 L-60 -152 L70 -152 L112 -102 C152 -98 174 -90 178 -70 L178 -36 Z"), color(c, "red")),
        ...part(k + 10, P("M-50 -140 L-6 -140 L-6 -106 L-82 -106 Z M6 -140 L64 -140 L94 -106 L6 -106 Z"), "#9cc8ef", { fine: true }),
        ...solid(k + 20, C(-100, -38, 74)),
        ...solid(k + 30, C(110, -38, 74)),
        ...part(k + 40, P(ring(-100, -38, 14) + " " + ring(110, -38, 14)), "#b8bcc4", { fine: true }),
      ],
      155
    ),
  bus: (k, c) =>
    art(
      [
        ...part(k, R(-220, -232, 440, 192), color(c, "yellow")),
        ...part(k + 10, P(grid(-200, -212, 6, 1, 52, 56, 12, 0)), "#9cc8ef", { fine: true }),
        ...line(k + 20, R(170, -212, 34, 150), { fine: true }),
        ...solid(k + 30, C(-130, -40, 76)),
        ...solid(k + 40, C(130, -40, 76)),
      ],
      232
    ),
  plane: (k, c) =>
    art(
      [
        ...part(k, P("M-170 -40 L-90 -100 L-40 -100 L-110 -40 Z"), color(c, "blue"), { fine: true }),
        ...part(k + 10, P("M-210 -90 C-210 -116 -180 -122 -150 -122 L170 -122 C214 -122 226 -96 220 -86 C214 -72 190 -66 160 -66 L-170 -66 C-196 -66 -210 -74 -210 -90 Z"), "#f6f2e6"),
        ...part(k + 20, P("M-200 -114 L-224 -190 L-180 -190 L-140 -122 Z"), color(c, "blue"), { fine: true }),
        ...part(k + 30, P("M-20 -100 L60 -170 L100 -170 L50 -100 Z"), color(c, "blue"), { fine: true }),
        ...part(k + 40, P(grid(-130, -110, 9, 1, 16, 16, 18, 0)), "#9cc8ef", { fine: true }),
        ...line(k + 50, P("M-208 -82 L218 -82"), { width: 5, stroke: color(c, "blue") }),
      ],
      190
    ),
  house: (k, c) =>
    art(
      [
        ...part(k, R(70, -280, 34, 70), color(undefined, "brown"), { fine: true }),
        ...part(k + 10, R(-120, -182, 240, 182), color(c, "tan")),
        ...part(k + 20, G([[-148, -176], [0, -292], [148, -176]]), color(undefined, "red")),
        ...part(k + 30, R(-26, -92, 52, 92), color(undefined, "brown"), { fine: true }),
        ...part(k + 40, R(50, -146, 48, 48), "#9cc8ef", { fine: true }),
        ...line(k + 50, P("M74 -146 L74 -98 M50 -122 L98 -122"), { fine: true }),
      ],
      292
    ),
  apartment: (k, c) =>
    art(
      [
        ...part(k, R(-110, -460, 220, 460), color(c, "gray"), { gap: 12 }),
        ...part(k + 10, P(grid(-88, -436, 4, 7, 32, 34, 14, 22)), "#f5e39a", { fine: true }),
        ...part(k + 20, R(-24, -60, 48, 60), color(undefined, "brown"), { fine: true }),
      ],
      460
    ),
  store: (k, c, text) => ({
    ...art(
      [
        ...part(k, R(-170, -222, 340, 222), "#efe6d2"),
        ...part(
          k + 10,
          P("M-182 -232 L182 -232 L182 -186 C162 -166 142 -166 122 -186 C102 -166 82 -166 62 -186 C42 -166 22 -166 2 -186 C-18 -166 -38 -166 -58 -186 C-78 -166 -98 -166 -118 -186 C-138 -166 -162 -166 -182 -186 Z"),
          color(c, "red")
        ),
        ...part(k + 20, R(-150, -150, 170, 110), "#9cc8ef", { fine: true }),
        ...part(k + 30, R(50, -130, 70, 130), color(undefined, "brown"), { fine: true }),
        ...part(k + 40, R(-150, -300, 300, 60), "#f6f2e6", { fine: true }),
      ],
      300
    ),
    texts: [{ text: text ?? "STORE", x: 0, y: -254, size: text && text.length > 10 ? 34 : 44 }],
  }),
  school: (k, c, text) => ({
    ...art(
      [
        ...part(k, R(-190, -222, 380, 222), color(c, "red"), { gap: 12 }),
        ...part(k + 10, G([[-210, -218], [0, -300], [210, -218]]), color(undefined, "gray")),
        ...part(k + 20, R(-36, -370, 72, 90), color(c, "red"), { fine: true }),
        ...part(k + 30, G([[-46, -366], [0, -420], [46, -366]]), color(undefined, "gray"), { fine: true }),
        ...part(k + 40, P(grid(-170, -190, 2, 2, 50, 44, 16, 22) + " " + grid(54, -190, 2, 2, 50, 44, 16, 22)), "#9cc8ef", { fine: true }),
        ...part(k + 50, R(-30, -86, 60, 86), color(undefined, "brown"), { fine: true }),
      ],
      420
    ),
    texts: text ? [{ text, x: 0, y: -104, size: 34, color: "#fbf8ef" }] : [],
  }),
  studio: (k, c, text) => ({
    ...art(
      [
        ...part(k, R(-170, -242, 340, 242), color(c, "navy"), { gap: 12 }),
        ...part(k + 10, R(-80, -300, 160, 50), color(undefined, "red"), { fine: true }),
        ...part(k + 20, R(-140, -200, 150, 100), "#9cc8ef", { fine: true }),
        ...part(k + 30, R(50, -130, 76, 130), color(undefined, "brown"), { fine: true }),
      ],
      300
    ),
    texts: [{ text: text ?? "ON AIR", x: 0, y: -262, size: 34, color: "#fbf8ef" }],
  }),
  stadium: (k, c) =>
    art(
      [
        ...line(k, P("M-300 -100 L-300 -330 M300 -100 L300 -330"), { width: 6 }),
        ...part(k + 10, P("M-340 -340 h80 v40 h-80 Z M260 -340 h80 v40 h-80 Z"), color(undefined, "yellow"), { fine: true }),
        ...part(k + 20, P("M-330 -60 C-330 -210 330 -210 330 -60 L310 0 L-310 0 Z"), color(c, "gray"), { gap: 12 }),
        ...line(k + 30, P("M-300 -70 C-300 -170 300 -170 300 -70 M-270 -50 C-270 -130 270 -130 270 -50"), { fine: true }),
        ...part(k + 40, P("M-180 0 C-180 -40 180 -40 180 0 Z"), color(undefined, "green"), { fine: true }),
      ],
      340
    ),
  stage: (k, c) =>
    art(
      [
        ...part(k, G([[-200, -380], [-120, -380], [-60, -80], [-300, -80]]), "#fff3b0", { fine: true, gap: 16 }),
        ...part(k + 10, G([[120, -380], [200, -380], [300, -80], [60, -80]]), "#fff3b0", { fine: true, gap: 16 }),
        ...part(k + 20, R(-310, -82, 620, 82), color(undefined, "brown")),
        ...part(k + 30, P("M-320 -420 L-240 -420 C-250 -300 -230 -180 -260 -82 L-320 -82 Z M320 -420 L240 -420 C250 -300 230 -180 260 -82 L320 -82 Z"), color(c, "red")),
        ...part(k + 40, R(-330, -440, 660, 30), color(c, "red"), { fine: true }),
        ...solid(k + 50, P("M-180 -410 h40 v26 h-40 Z M140 -410 h40 v26 h-40 Z")),
      ],
      440
    ),
  crowd: (k) => {
    const marks: Mark[] = [];
    const shirts = ["red", "blue", "green", "purple", "orange", "teal", "pink", "yellow"];
    for (let i = 0; i < 13; i++) {
      const x = -330 + i * 55;
      const y = -10 - ((i * 37) % 3) * 14;
      marks.push(...part(k + i * 10, P(`M${x - 30} ${y} C${x - 30} ${y - 70} ${x + 30} ${y - 70} ${x + 30} ${y} Z`), color(shirts[i % 8], "red"), { fine: true, gap: 8 }));
      marks.push(...line(k + i * 10 + 5, C(x, y - 84, 40), { fine: true }));
      if (i % 3 === 1) marks.push(...line(k + i * 10 + 7, P(`M${x + 22} ${y - 50} L${x + 40} ${y - 128}`), { fine: true, width: 4 }));
    }
    return art(marks, 140);
  },
  skyline: (k, c) => {
    const towers: [number, number, number][] = [
      [-340, 220, 90], [-250, 320, 80], [-170, 260, 100], [-70, 380, 90], [20, 300, 80], [100, 240, 110], [210, 340, 80], [290, 200, 70],
    ];
    const marks: Mark[] = [];
    towers.forEach(([x, h, w], i) => {
      marks.push(...part(k + i * 10, R(x, -h, w, h), color(c, i % 2 ? "gray" : "navy"), { fine: true, gap: 11 }));
      marks.push(...part(k + i * 10 + 5, P(grid(x + 14, -h + 20, 2, Math.floor((h - 40) / 50), 18, 22, w - 64, 28)), "#f5e39a", { fine: true, gap: 6 }));
    });
    return art(marks, 380);
  },
  palm: (k) =>
    art(
      [
        ...part(k, P("M-12 0 C-6 -120 10 -250 30 -332 L46 -330 C26 -250 14 -120 16 0 Z"), color(undefined, "brown"), { fine: true }),
        ...part(k + 10, P("M38 -334 C0 -380 -80 -370 -120 -320 C-70 -350 -20 -346 38 -334 Z"), color(undefined, "green"), { fine: true }),
        ...part(k + 20, P("M38 -334 C80 -390 160 -370 190 -310 C140 -350 90 -350 38 -334 Z"), color(undefined, "green"), { fine: true }),
        ...part(k + 30, P("M38 -334 C10 -400 40 -440 80 -450 C50 -410 46 -370 38 -334 Z"), color(undefined, "green"), { fine: true }),
        ...part(k + 40, P("M38 -334 C-10 -330 -60 -280 -70 -230 C-40 -280 0 -310 38 -334 Z"), color(undefined, "green"), { fine: true }),
        ...part(k + 50, P("M38 -334 C90 -330 130 -280 140 -230 C110 -280 80 -310 38 -334 Z"), color(undefined, "green"), { fine: true }),
      ],
      450
    ),
  tree: (k, c) =>
    art(
      [
        ...part(k, R(-18, -150, 36, 150), color(undefined, "brown"), { fine: true }),
        ...part(k + 10, P("M-110 -170 C-150 -200 -130 -270 -80 -270 C-80 -330 -10 -350 20 -310 C60 -350 130 -320 120 -260 C160 -240 150 -170 100 -160 C80 -130 -80 -130 -110 -170 Z"), color(c, "green")),
      ],
      340
    ),
  sun: (k, c) =>
    art(
      [
        ...line(
          k,
          P(
            Array.from({ length: 12 }, (_, i) => {
              const a = (i * Math.PI) / 6;
              return `M${(Math.cos(a) * 82).toFixed(1)} ${(-110 + Math.sin(a) * 82).toFixed(1)} L${(Math.cos(a) * 108).toFixed(1)} ${(-110 + Math.sin(a) * 108).toFixed(1)}`;
            }).join(" ")
          ),
          { width: 5, stroke: "#e0a10f" }
        ),
        ...part(k + 10, C(0, -110, 130), color(c, "yellow")),
      ],
      220
    ),
  moon: (k, c) => art(part(k, P("M20 -200 C-62 -190 -72 -30 20 -20 C-32 -50 -32 -170 20 -200 Z"), color(c, "yellow")), 200),
  cloud: (k, c) =>
    art(part(k, P("M-110 -10 C-152 -10 -152 -72 -100 -68 C-100 -122 -20 -132 -10 -92 C20 -132 100 -122 90 -72 C152 -72 152 -10 110 -10 Z"), color(c, "white")), 125),
  pin: (k, c) =>
    art(
      [
        ...part(k, P("M0 0 C-20 -50 -66 -90 -66 -126 C-66 -166 -34 -190 0 -190 C34 -190 66 -166 66 -126 C66 -90 20 -50 0 0 Z"), color(c, "red")),
        ...part(k + 10, C(0, -128, 46), "#fbf8ef", { fine: true }),
      ],
      190
    ),
  globe: (k, c) =>
    art(
      [
        ...part(k, C(0, -110, 212), color(c, "blue"), { gap: 10 }),
        ...part(
          k + 10,
          P("M-70 -170 C-40 -190 -10 -170 -20 -140 C-30 -110 -70 -120 -80 -140 Z M10 -100 C40 -120 80 -100 70 -60 C60 -30 20 -20 10 -50 Z M-60 -80 C-40 -90 -30 -60 -50 -40 C-70 -40 -80 -60 -60 -80 Z"),
          color(undefined, "green"),
          { fine: true }
        ),
        ...line(k + 20, E(0, -110, 90, 212), { fine: true, width: 2 }),
        ...line(k + 30, L(-106, -110, 106, -110), { fine: true, width: 2 }),
      ],
      216
    ),
  calendar: (k, c, text) => ({
    ...art(
      [
        ...part(k, R(-100, -222, 200, 212), "#f6f2e6"),
        ...part(k + 10, R(-100, -222, 200, 58), color(c, "red"), { fine: true }),
        ...line(k + 20, P("M-50 -240 L-50 -205 M50 -240 L50 -205"), { width: 6 }),
      ],
      240
    ),
    texts: [{ text: text ?? "", x: 0, y: -52, size: text && text.length > 4 ? 52 : 78 }],
  }),
  contract: (k, _c, text) => ({
    ...art(
      [
        ...part(k, R(-90, -240, 180, 240), "#f6f2e6"),
        ...line(k + 10, P(Array.from({ length: 6 }, (_, i) => `M-64 ${-168 + i * 22} L64 ${-168 + i * 22}`).join(" ")), { fine: true, width: 2, stroke: "#777" }),
        ...line(k + 20, P("M-60 -30 C-40 -60 -30 -10 -10 -40 C0 -55 10 -20 30 -36 C40 -44 50 -30 64 -34"), { fine: true, width: 3, stroke: "#2c3e70" }),
      ],
      240,
      { grip: [-80, -120], holdScale: 0.45 }
    ),
    texts: [{ text: text ?? "CONTRACT", x: 0, y: -196, size: 30 }],
  }),
  clock: (k, c) =>
    art(
      [
        ...part(k, C(0, -100, 200), color(c, "white")),
        ...line(
          k + 10,
          P(
            Array.from({ length: 12 }, (_, i) => {
              const a = (i * Math.PI) / 6;
              return `M${(Math.cos(a) * 80).toFixed(1)} ${(-100 + Math.sin(a) * 80).toFixed(1)} L${(Math.cos(a) * 92).toFixed(1)} ${(-100 + Math.sin(a) * 92).toFixed(1)}`;
            }).join(" ")
          ),
          { fine: true, width: 3 }
        ),
        ...line(k + 20, P("M0 -100 L0 -160 M0 -100 L42 -86"), { width: 6 }),
      ],
      200
    ),
  chart: (k, c, text) => {
    const down = text === "down";
    const stroke = color(c, down ? "red" : "green");
    return art(
      [
        ...line(k, P("M-150 -250 L-150 0 L160 0"), { width: 5 }),
        ...line(k + 10, P(down ? "M-140 -220 L-80 -170 L-30 -190 L30 -110 L80 -130 L140 -30" : "M-140 -30 L-80 -70 L-30 -50 L30 -130 L80 -110 L140 -220"), { width: 7, stroke }),
        ...line(k + 20, P(down ? "M110 -50 L140 -30 L140 -66" : "M106 -212 L140 -220 L136 -186"), { width: 7, stroke }),
      ],
      250
    );
  },
  camera: (k, c) =>
    art(
      [
        ...part(k, R(-60, -168, 60, 28), color(c, "black"), { fine: true }),
        ...part(k + 10, R(-110, -142, 220, 142), color(c, "black"), { gap: 10 }),
        ...part(k + 20, C(0, -72, 96), color(undefined, "gray"), { fine: true }),
        ...solid(k + 30, C(0, -72, 52)),
        ...part(k + 40, R(60, -128, 34, 20), "#f6f2e6", { fine: true }),
      ],
      168,
      { grip: [-100, -70], holdScale: 0.45 }
    ),
  tv: (k, c) =>
    art(
      [
        ...line(k, P("M-20 -222 L-70 -290 M20 -222 L70 -290"), { width: 4 }),
        ...part(k + 10, R(-150, -222, 300, 196), color(c, "brown")),
        ...part(k + 20, R(-128, -204, 200, 160), "#9cc8ef", { fine: true }),
        ...line(k + 30, P(ring(110, -180, 12) + " " + ring(110, -130, 12)), { fine: true }),
        ...line(k + 40, P("M-110 -26 L-120 0 M110 -26 L120 0"), { width: 5 }),
      ],
      290
    ),
  radio: (k, c) =>
    art(
      [
        ...line(k, L(80, -150, 130, -260), { width: 4 }),
        ...line(k + 5, P("M-80 -150 C-80 -200 80 -200 80 -150"), { width: 6 }),
        ...part(k + 10, R(-130, -152, 260, 152), color(c, "teal")),
        ...part(k + 20, C(-60, -76, 96), color(undefined, "gray"), { fine: true }),
        ...line(k + 30, P("M-96 -96 L-24 -96 M-104 -76 L-16 -76 M-96 -56 L-24 -56"), { fine: true, width: 2 }),
        ...part(k + 40, R(20, -120, 90, 40), "#f5e39a", { fine: true }),
        ...line(k + 50, P(ring(50, -50, 14) + " " + ring(92, -50, 14)), { fine: true }),
      ],
      260
    ),
  newspaper: (k, _c, text) => ({
    ...art(
      [
        ...part(k, R(-130, -300, 260, 300), "#f6f2e6"),
        ...line(k + 10, L(-110, -230, 110, -230), { width: 3 }),
        ...part(k + 20, R(-110, -210, 100, 80), color(undefined, "gray"), { fine: true }),
        ...line(
          k + 30,
          P(Array.from({ length: 8 }, (_, i) => `M10 ${-206 + i * 22} L110 ${-206 + i * 22}` + (i > 3 ? ` M-110 ${-206 + i * 22} L-10 ${-206 + i * 22}` : "")).join(" ")),
          { fine: true, width: 2, stroke: "#777" }
        ),
      ],
      300,
      { grip: [-120, -150], holdScale: 0.45 }
    ),
    texts: [{ text: text ?? "NEWS", x: 0, y: -246, size: text && text.length > 10 ? 30 : 42 }],
  }),
  bed: (k, c) =>
    art(
      [
        ...part(k, R(-200, -200, 30, 200), color(undefined, "brown"), { fine: true }),
        ...part(k + 10, R(-170, -90, 370, 50), "#f6f2e6"),
        ...part(k + 20, E(-120, -110, 90, 40), "#f6f2e6", { fine: true }),
        ...part(k + 30, P("M-60 -92 L200 -92 L200 -40 L-60 -40 Z"), color(c, "blue")),
        ...line(k + 40, P("M-160 -40 L-160 0 M190 -40 L190 0"), { width: 6 }),
      ],
      200
    ),
  desk: (k, c) =>
    art(
      [
        ...part(k, R(-180, -172, 360, 24), color(c, "brown")),
        ...line(k + 10, P("M-166 -148 L-166 0 M166 -148 L166 0"), { width: 7 }),
        ...part(k + 20, R(40, -148, 110, 70), color(c, "brown"), { fine: true }),
        ...line(k + 30, L(80, -114, 110, -114), { width: 4 }),
      ],
      172
    ),
  suitcase: (k, c) =>
    art(
      [
        ...line(k, P("M-36 -170 L-36 -200 L36 -200 L36 -170"), { width: 7 }),
        ...part(k + 10, R(-110, -172, 220, 172), color(c, "brown")),
        ...line(k + 20, P("M-60 -172 L-60 0 M60 -172 L60 0"), { width: 4 }),
      ],
      200,
      { grip: [0, -200], holdScale: 0.5 }
    ),
  fire: (k, c) =>
    art(
      [
        ...part(k, P("M0 0 C-90 0 -100 -80 -60 -140 C-50 -100 -30 -100 -30 -110 C-40 -160 0 -200 20 -230 C20 -180 80 -150 80 -80 C90 -100 90 -120 86 -130 C120 -80 100 0 0 0 Z"), color(c, "orange")),
        ...part(k + 10, P("M0 -6 C-40 -6 -50 -50 -20 -90 C-10 -60 10 -70 6 -100 C40 -70 50 -6 0 -6 Z"), color(undefined, "yellow"), { fine: true }),
      ],
      230
    ),
  lightning: (k, c) => art(part(k, G([[20, -240], [-60, -100], [-6, -100], [-30, 0], [70, -140], [14, -140], [50, -240]]), color(c, "yellow")), 240),
  question: (k, c) =>
    art(
      [
        ...line(k, P("M-50 -150 C-50 -214 52 -214 52 -150 C52 -110 0 -104 0 -60"), { width: 12, stroke: color(c, PENCIL) }),
        ...solid(k + 10, C(0, -18, 24), color(c, PENCIL)),
      ],
      210
    ),
  exclamation: (k, c) => art([...line(k, P("M0 -210 L0 -64"), { width: 14, stroke: color(c, PENCIL) }), ...solid(k + 10, C(0, -18, 24), color(c, PENCIL))], 210),
  billboard: (k, c, text) => ({
    ...art(
      [
        ...part(k, P("M-150 -140 h22 v140 h-22 Z M128 -140 h22 v140 h-22 Z"), color(undefined, "brown"), { fine: true }),
        ...part(k + 10, R(-230, -360, 460, 222), color(c, "white")),
        ...line(k + 20, R(-214, -344, 428, 190), { fine: true, width: 2 }),
      ],
      360
    ),
    texts: [{ text: text ?? "", x: 0, y: -224, size: text && text.length > 14 ? 44 : 60 }],
  }),
  sign: (k, c, text) => ({
    ...art([...part(k, R(-8, -200, 16, 200), color(undefined, "brown"), { fine: true }), ...part(k + 10, R(-120, -270, 240, 92), color(c, "white"))], 270),
    texts: [{ text: text ?? "", x: 0, y: -208, size: text && text.length > 12 ? 30 : 40 }],
  }),
  flag: (k, c) =>
    art(
      [...line(k, L(-90, 0, -90, -300), { width: 6 }), ...part(k + 10, P("M-90 -292 C-40 -312 0 -272 60 -292 L60 -192 C0 -172 -40 -212 -90 -192 Z"), color(c, "red"))],
      300,
      { grip: [-90, -80], holdScale: 0.5 }
    ),
  x: (k, c) => art(line(k, P("M-90 -190 L90 -10 M90 -190 L-90 -10"), { width: 14, stroke: color(c, "red") }), 200),
  check: (k, c) => art(line(k, P("M-90 -100 L-30 -30 L100 -200"), { width: 14, stroke: color(c, "green") }), 200),
  piano: (k, c) =>
    art(
      [
        ...part(k, P("M-200 -120 L-200 -210 L60 -210 C120 -210 140 -170 200 -150 L200 -120 Z"), color(c, "black"), { gap: 10 }),
        ...part(k + 10, R(-200, -130, 120, 20), "#f6f2e6", { fine: true }),
        ...line(k + 20, P("M-180 -120 L-180 0 M180 -120 L180 0 M-60 -120 L-60 0"), { width: 7 }),
        ...line(k + 30, P("M60 -210 L140 -300"), { width: 4 }),
      ],
      300
    ),
  spotlight: (k, c) =>
    art([...part(k, G([[-30, -300], [30, -300], [130, 0], [-130, 0]]), "#fff3b0", { fine: true, gap: 16 }), ...part(k + 10, R(-40, -340, 80, 50), color(c, "black"), { fine: true })], 340),
  ticket: (k, c, text) => ({
    ...art(
      [
        ...part(k, P("M-110 -100 L110 -100 L110 -66 C94 -62 94 -38 110 -34 L110 0 L-110 0 L-110 -34 C-94 -38 -94 -62 -110 -66 Z"), color(c, "orange")),
        ...line(k + 10, P("M60 -96 L60 -4"), { fine: true, width: 2 }),
      ],
      100,
      { grip: [-96, -50], holdScale: 0.5 }
    ),
    texts: [{ text: text ?? "ADMIT ONE", x: -20, y: -38, size: 28 }],
  }),
  grocerybag: (k, c) =>
    art(
      [
        ...part(k, P("M-30 -200 C-40 -240 -10 -250 0 -230 C10 -260 50 -250 40 -200 Z"), color(undefined, "green"), { fine: true }),
        ...part(k + 10, R(14, -246, 22, 60), color(undefined, "yellow"), { fine: true }),
        ...part(k + 20, P("M-80 0 L-90 -200 L90 -200 L80 0 Z"), color(c, "tan")),
        ...line(k + 30, P("M-90 -200 L-74 -180 L74 -180 L90 -200"), { fine: true }),
      ],
      250,
      { grip: [0, -120], holdScale: 0.6 }
    ),
  note: (k, c) =>
    art(
      [
        ...line(k, P("M-30 -40 L-30 -180 L50 -200 L50 -60"), { width: 7, stroke: color(c, PENCIL) }),
        ...line(k + 5, P("M-30 -160 L50 -180"), { width: 10, stroke: color(c, PENCIL) }),
        ...solid(k + 10, E(-46, -36, 44, 32), color(c, PENCIL)),
        ...solid(k + 20, E(34, -56, 44, 32), color(c, PENCIL)),
      ],
      200
    ),
  door: (k, c) => art([...part(k, R(-70, -280, 140, 280), color(c, "brown")), ...solid(k + 10, C(44, -140, 16))], 280),
  bank: (k, c, text) => ({
    ...art(
      [
        ...part(k, G([[-200, -260], [0, -340], [200, -260]]), color(c, "gray")),
        ...part(k + 10, R(-190, -262, 380, 30), color(c, "gray"), { fine: true }),
        ...part(k + 20, P(rects([[-170, -232, 34, 196], [-90, -232, 34, 196], [56, -232, 34, 196], [136, -232, 34, 196]])), "#efe6d2", { fine: true }),
        ...part(k + 30, R(-210, -36, 420, 36), color(c, "gray"), { fine: true }),
      ],
      340
    ),
    texts: [{ text: text ?? "BANK", x: 0, y: -272, size: 34 }],
  }),
};

export const PROP_NAMES = Object.keys(PROPS);

export function propArt(name: string, seed: number, c?: string, text?: string): Art | null {
  const fn = PROPS[name];
  return fn ? fn(seed, c, text) : null;
}

// ─────────────────────────────── person ───────────────────────────────

export interface PersonOpts {
  skin?: string;
  hair?: string;
  hairColor?: string;
  hatColor?: string;
  shirt?: string;
  pants?: string;
  shoes?: string;
  outfit?: string;
  expression?: string;
  pose?: string;
  holding?: string;
  holdingColor?: string;
  accessory?: string | string[];
  beard?: string;
}

export const PERSON_OPTIONS = {
  skin: ["light", "tan", "brown", "dark"],
  hair: ["short", "spiky", "buzz", "long", "ponytail", "bun", "curly", "afro", "mohawk", "dreads", "cap", "beanie", "bald"],
  outfit: ["tshirt", "hoodie", "suit", "jacket", "dress", "tanktop"],
  expression: ["happy", "laugh", "neutral", "sad", "surprised", "angry", "cool", "determined"],
  pose: ["stand", "wave", "cheer", "point", "shrug", "think", "hold", "sing", "facepalm"],
  accessory: ["headphones", "chain", "glasses", "sunglasses", "crown", "earrings", "tie", "bunnyears"],
  beard: ["none", "stubble", "beard", "mustache", "goatee"],
};

// Head centre.
const HY = -372;

type Arm = [number, number, number, number, number, number];
const STAND_F: Arm = [44, -288, 62, -222, 64, -160];
const STAND_B: Arm = [-44, -288, -62, -222, -64, -160];
const POSES: Record<string, { f: Arm; b: Arm }> = {
  stand: { f: STAND_F, b: STAND_B },
  wave: { f: [44, -288, 104, -318, 118, -402], b: STAND_B },
  cheer: { f: [44, -288, 92, -352, 104, -434], b: [-44, -288, -92, -352, -104, -434] },
  point: { f: [44, -288, 122, -296, 198, -302], b: STAND_B },
  shrug: { f: [44, -288, 92, -246, 124, -300], b: [-44, -288, -92, -246, -124, -300] },
  think: { f: [44, -288, 80, -226, 22, -318], b: STAND_B },
  hold: { f: [44, -288, 84, -232, 120, -248], b: STAND_B },
  sing: { f: [44, -288, 86, -250, 54, -302], b: STAND_B },
  facepalm: { f: [44, -288, 72, -250, 14, -380], b: STAND_B },
  guitar: { f: [44, -288, 74, -236, 26, -206], b: [-44, -288, -80, -260, -128, -300] },
};

export function personArt(seed: number, o: PersonOpts): Art {
  const k = seed;
  const skin = SKIN[o.skin ?? "light"] ?? color(o.skin, SKIN.light);
  const hairC = color(o.hairColor, "#3b2a1e");
  const shirt = color(o.shirt, "#3a78d6");
  const pants = color(o.pants, "#2c3e70");
  const shoes = color(o.shoes, "#2b2b2b");
  const hair = o.hair ?? "short";
  const outfit = o.outfit ?? "tshirt";
  const acc = new Set(Array.isArray(o.accessory) ? o.accessory : o.accessory ? [o.accessory] : []);
  const holding = o.holding;
  let poseName = o.pose ?? (holding === "microphone" ? "sing" : holding ? "hold" : "stand");
  if (holding === "guitar") poseName = "guitar";
  const pose = POSES[poseName] ?? POSES.stand;
  const marks: Mark[] = [];
  const add = (...ms: Mark[][]) => ms.forEach((m) => marks.push(...m));

  const arm = (a: Arm, s: number) => {
    add(line(s, P(`M${a[0]} ${a[1]} Q${a[2]} ${a[3]} ${a[4]} ${a[5]}`), { width: 7 }));
    add(part(s + 3, C(a[4], a[5], 28), skin, { fine: true, gap: 6 }));
  };

  // back hair
  if (hair === "long" || hair === "dreads") add(part(k, P("M-64 -380 C-72 -452 72 -452 64 -380 L72 -290 L-72 -290 Z"), hairC, { fine: true, gap: 7, angle: 80 }));
  if (hair === "afro") add(part(k, C(0, HY - 22, 196), hairC, { fine: true, gap: 6, angle: 60 }));
  if (hair === "ponytail") add(part(k, P("M48 -420 C102 -424 116 -360 96 -316 C88 -360 72 -392 48 -402 Z"), hairC, { fine: true, gap: 6 }));

  // back arm
  arm(pose.b, k + 20);

  // legs, shoes
  if (outfit === "dress") {
    add(line(k + 30, P("M-20 -100 L-26 -8 M20 -100 L26 -8"), { width: 7 }));
  } else {
    add(part(k + 30, P("M-46 -164 L46 -164 L48 -8 L10 -8 L2 -112 L-6 -8 L-48 -8 Z"), pants, { gap: 9 }));
  }
  add(part(k + 40, E(-30, -6, 50, 18), shoes, { fine: true, gap: 5 }), part(k + 45, E(30, -6, 50, 18), shoes, { fine: true, gap: 5 }));

  // torso
  if (outfit === "dress") {
    add(part(k + 50, P("M-40 -298 C-20 -308 20 -308 40 -298 C46 -262 44 -220 40 -200 L78 -96 L-78 -96 L-40 -200 C-44 -220 -46 -262 -40 -298 Z"), shirt));
  } else if (outfit === "tanktop") {
    add(part(k + 50, P("M-30 -300 L-20 -300 C-10 -280 10 -280 20 -300 L30 -300 C46 -262 54 -202 50 -158 L-50 -158 C-54 -202 -46 -262 -30 -300 Z"), shirt));
  } else {
    add(part(k + 50, P("M-44 -298 C-20 -308 20 -308 44 -298 C52 -262 54 -202 50 -158 L-50 -158 C-54 -202 -52 -262 -44 -298 Z"), shirt));
  }
  if (outfit === "hoodie") {
    add(line(k + 55, P("M-36 -302 C-30 -272 30 -272 36 -302"), { fine: true, width: 3 }));
    add(line(k + 57, P("M-10 -284 L-12 -240 M10 -284 L12 -240"), { fine: true, width: 2 }));
    add(line(k + 59, P("M-32 -210 L32 -210 L38 -172 L-38 -172 Z"), { fine: true, width: 2.5 }));
  }
  if (outfit === "suit") {
    add(part(k + 55, P("M-18 -304 L0 -240 L18 -304 Z"), "#f6f2e6", { fine: true }));
    add(line(k + 57, P("M-18 -304 L-6 -230 L-24 -190 M18 -304 L6 -230 L24 -190"), { fine: true, width: 2.5 }));
    acc.add("tie");
  }
  if (outfit === "jacket") add(line(k + 55, P("M0 -300 L0 -160 M-20 -304 L-8 -270 L0 -300 L8 -270 L20 -304"), { fine: true, width: 2.5 }));
  if (outfit === "tshirt") add(line(k + 55, P("M-16 -304 Q0 -290 16 -304"), { fine: true, width: 2.5 }));

  // neck + head
  add(part(k + 60, R(-11, -318, 22, 18), skin, { fine: true, gap: 6 }));
  add(part(k + 65, C(0, HY, 118), skin, { fine: true, width: 3.5, gap: 8 }));

  // beard (before the mouth)
  const beard = o.beard ?? "none";
  if (beard === "beard") add(part(k + 70, P("M-58 -372 C-58 -300 58 -300 58 -372 C46 -338 22 -330 0 -330 C-22 -330 -46 -338 -58 -372 Z"), hairC, { fine: true, gap: 5 }));
  if (beard === "goatee") add(part(k + 70, P("M-14 -336 L14 -336 L8 -318 L-8 -318 Z"), hairC, { fine: true, gap: 4 }));
  if (beard === "stubble")
    add(
      line(
        k + 70,
        P(
          Array.from({ length: 11 }, (_, i) => {
            const a = Math.PI * (0.12 + (0.76 * i) / 10);
            return `M${(Math.cos(a) * 46).toFixed(1)} ${(HY + 18 + Math.sin(a) * 34).toFixed(1)} l2 5`;
          }).join(" ")
        ),
        { fine: true, width: 2 }
      )
    );

  // front hair / hats
  const H: Record<string, string> = {
    short: "M-58 -378 C-62 -440 -20 -446 0 -446 C24 -446 62 -440 58 -378 C52 -404 34 -414 6 -412 C-20 -418 -46 -406 -58 -378 Z",
    buzz: "M-56 -386 C-58 -432 58 -432 56 -386 C40 -404 -40 -404 -56 -386 Z",
    spiky: "M-58 -380 L-62 -420 L-40 -414 L-36 -456 L-14 -430 L0 -466 L14 -430 L36 -456 L40 -414 L62 -420 L58 -380 C40 -404 -40 -404 -58 -380 Z",
    long: "M-60 -384 C-58 -438 58 -438 60 -384 C42 -410 -12 -418 -60 -384 Z",
    dreads: "M-60 -384 C-58 -438 58 -438 60 -384 C42 -410 -12 -418 -60 -384 Z",
    ponytail: "M-58 -380 C-60 -440 60 -440 58 -380 C40 -406 -40 -406 -58 -380 Z",
    bun: "M-58 -380 C-60 -440 60 -440 58 -380 C40 -406 -40 -406 -58 -380 Z",
    mohawk: "M-12 -428 C-20 -472 -6 -498 0 -502 C6 -498 20 -472 12 -428 Z",
  };
  if (H[hair]) add(part(k + 80, P(H[hair]), hairC, { fine: true, gap: 6, angle: 70 }));
  if (hair === "bun") add(part(k + 85, C(0, -452, 46), hairC, { fine: true, gap: 6 }));
  if (hair === "dreads") add(line(k + 85, P("M-62 -360 L-66 -300 M-50 -350 L-54 -296 M50 -350 L54 -296 M62 -360 L66 -300"), { width: 5, stroke: hairC }));
  if (hair === "curly")
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (1.05 + (0.9 * i) / 6);
      add(part(k + 80 + i * 2, C(Math.cos(a) * 54, HY + Math.sin(a) * 50, 38), hairC, { fine: true, gap: 6 }));
    }
  if (hair === "afro") add(line(k + 80, P("M-60 -420 q10 -10 20 0 M-10 -450 q10 -10 20 0 M40 -424 q10 -10 20 0"), { fine: true, width: 2 }));
  if (hair === "cap") {
    const hat = color(o.hatColor, "#d94434");
    add(part(k + 80, P("M-62 -386 C-62 -452 62 -452 62 -386 Z"), hat, { fine: true }));
    add(part(k + 85, P("M-62 -386 Q20 -394 108 -382 Q64 -402 20 -404 Z"), hat, { fine: true }));
  }
  if (hair === "beanie") {
    const hat = color(o.hatColor, "#d94434");
    add(part(k + 80, P("M-62 -390 C-64 -462 64 -462 62 -390 Z"), hat, { fine: true }));
    add(part(k + 84, R(-66, -398, 132, 20), hat, { fine: true }));
    add(part(k + 88, C(0, -462, 26), hat, { fine: true }));
  }

  // face
  const expr = o.expression ?? "happy";
  const eyes = (big: boolean) => {
    const d = big ? 15 : 11;
    add(solid(k + 100, C(-20, -380, d)), solid(k + 101, C(20, -380, d)));
  };
  const brows = (d: string) => add(line(k + 104, P(d), { fine: true, width: 3.5 }));
  const mouth = (d: string, filled = false) => (filled ? add(solid(k + 108, P(d), "#5a2424")) : add(line(k + 108, P(d), { fine: true, width: 3.5 })));
  switch (expr) {
    case "laugh":
      add(line(k + 100, P("M-28 -382 Q-20 -390 -12 -382 M12 -382 Q20 -390 28 -382"), { fine: true, width: 3.5 }));
      mouth("M-24 -352 Q0 -318 24 -352 Z", true);
      break;
    case "sad":
      eyes(false);
      brows("M-30 -398 L-10 -404 M10 -404 L30 -398");
      mouth("M-18 -336 Q0 -350 18 -336");
      break;
    case "surprised":
      eyes(true);
      brows("M-32 -404 Q-20 -414 -8 -404 M8 -404 Q20 -414 32 -404");
      add(line(k + 108, E(0, -342, 22, 28), { fine: true, width: 3.5 }));
      break;
    case "angry":
      eyes(false);
      brows("M-32 -404 L-10 -394 M10 -394 L32 -404");
      mouth("M-16 -340 L16 -340");
      break;
    case "neutral":
      eyes(false);
      mouth("M-15 -344 L15 -344");
      break;
    case "determined":
      eyes(false);
      brows("M-32 -400 L-10 -394 M10 -394 L32 -400");
      mouth("M-18 -346 Q0 -338 18 -348");
      break;
    case "cool":
      acc.add("sunglasses");
      mouth("M-16 -346 Q4 -334 20 -350");
      break;
    default:
      eyes(false);
      mouth("M-22 -350 Q0 -330 22 -350");
  }
  if (acc.has("sunglasses")) add(solid(k + 110, P("M-44 -392 L-4 -392 L-8 -368 L-40 -368 Z M4 -392 L44 -392 L40 -368 L8 -368 Z"), "#1e1e1e"), line(k + 111, L(-6, -388, 6, -388), { fine: true }));
  if (acc.has("glasses")) add(line(k + 110, P(ring(-22, -380, 17) + " " + ring(22, -380, 17) + " M-5 -382 L5 -382"), { fine: true, width: 3 }));
  if (beard === "mustache") add(solid(k + 112, P("M-22 -354 Q0 -368 22 -354 Q0 -350 -22 -354 Z"), hairC));
  if (acc.has("earrings")) add(part(k + 114, C(-58, -352, 10), "#d4a017", { fine: true }), part(k + 115, C(58, -352, 10), "#d4a017", { fine: true }));
  if (acc.has("headphones")) {
    add(line(k + 116, P("M-62 -372 C-70 -470 70 -470 62 -372"), { width: 8 }));
    add(part(k + 118, R(-74, -398, 22, 52), "#d94434", { fine: true }), part(k + 119, R(52, -398, 22, 52), "#d94434", { fine: true }));
  }
  if (acc.has("bunnyears")) {
    add(part(k + 128, P("M-40 -414 C-74 -540 -10 -560 -14 -426 Z M40 -414 C74 -540 10 -560 14 -426 Z"), "#f6f2e6", { fine: true, gap: 12 }));
    add(part(k + 129, P("M-34 -430 C-54 -520 -20 -530 -22 -432 Z M34 -430 C54 -520 20 -530 22 -432 Z"), "#ef79a8", { fine: true, gap: 6 }));
  }
  if (acc.has("crown")) add(xform(PROPS.crown(k + 120).marks, { s: 0.5, dy: -428 }));
  if (acc.has("tie")) add(part(k + 124, P("M-7 -300 L7 -300 L10 -226 L0 -212 L-10 -226 Z"), "#d94434", { fine: true }));
  if (acc.has("chain")) add(line(k + 126, P("M-30 -302 Q0 -240 30 -302"), { width: 4, stroke: "#d4a017" }), part(k + 127, C(0, -254, 18), "#d4a017", { fine: true }));

  // held item, then the front arm over it
  if (holding) {
    const item = PROPS[holding]?.(k + 140, o.holdingColor);
    if (item) {
      if (holding === "guitar") {
        add(xform(item.marks, { s: 0.72, rot: -58, dx: 8, dy: -150 }));
      } else {
        const [gx, gy] = item.grip ?? [0, -item.h / 2];
        const s = item.holdScale ?? 0.45;
        const hand = pose.f;
        const rot = holding === "microphone" && poseName === "sing" ? -38 : 0;
        add(xform(xform(item.marks, { dx: -gx, dy: -gy }), { s, rot, dx: hand[4], dy: hand[5] }));
      }
    }
  }
  arm(pose.f, k + 150);

  return { marks, texts: [], h: 470 };
}
