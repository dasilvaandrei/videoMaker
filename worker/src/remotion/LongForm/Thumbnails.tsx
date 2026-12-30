// Thumbnail style experiments for the long-form videos (16:9, 1280x720).
// Four looks built from the same pencil drawings:
//   split — "before" in grey pencil | torn edge | "after" on a hot stage
//   chalk — white chalk on a dark board, spotlight, old job crossed out
//   pop   — notebook paper, highlighter burst, "FROM THIS… TO THIS!"
//   torn  — the page ripped open onto a stage, the artist bursting out
// Everything is laid out on the 1920x1080 page and scaled down.

import React, { useMemo } from "react";
import { AbsoluteFill } from "remotion";
import { handFont } from "../ArtistHistory/sketchKit.js";
import { buildPage, H, W, type EpisodeElement } from "./elements.js";
import { Drawn, markerFont, Paper } from "./LongForm.js";
import type { PersonOpts } from "./catalog.js";

export type ThumbVariant = "split" | "chalk" | "pop" | "torn";

export type LongFormThumbVariantProps = {
  variant: ThumbVariant;
  artist: string;
  /** The artist now (mic, sunglasses…). */
  person: PersonOpts;
  /** The artist before the fame (holding the old job's prop). */
  beforePerson: PersonOpts;
  /** Catalog prop for the old life, e.g. "grocerybag". */
  beforeProp: string;
  beforeYear: string;
  beforeLabel: string;
  afterYear: string;
  afterLabel: string;
  /** Short sticky-note stat, e.g. "128M WATCHED". */
  stat?: string;
};

const INK = "#2a2522";
const RED = "#e23a2c";
const YELLOW = "#ffd83d";

/** Font size so `text` (Permanent Marker, ~0.64 em per letter) fits `width` px, at most `max`. By longest word when it wraps. */
const fit = (text: string, max: number, width: number, wraps = false) => {
  const n = wraps ? Math.max(...text.split(/\s+/).map((w) => w.length)) : text.length;
  return Math.round(Math.min(max, width / (Math.max(1, n) * 0.64)));
};

const outline = (stroke: string, width: number): React.CSSProperties => ({ WebkitTextStroke: `${width}px ${stroke}`, paintOrder: "stroke fill" });

/** Deterministic jitter so the torn edges look the same on every render. */
const rand = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** A ragged closed outline around an ellipse (a tear in the page). */
function tearPath(cx: number, cy: number, rx: number, ry: number, seed: number, n = 70): string {
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const j = 1 + (rand(seed + i) - 0.5) * 0.16 + (i % 2 ? 0.035 : -0.035);
    return `${(cx + Math.cos(a) * rx * j).toFixed(1)} ${(cy + Math.sin(a) * ry * j).toFixed(1)}`;
  });
  return `M${pts.join(" L")} Z`;
}

/** A vertical zig-zag torn edge at x, closed to the right side of the page. */
function rightOfTear(x: number, seed: number): string {
  const n = 28;
  const pts = Array.from({ length: n + 1 }, (_, i) => `${(x + (rand(seed + i) - 0.5) * 60 + (i % 2 ? 14 : -14)).toFixed(1)} ${((i / n) * H).toFixed(1)}`);
  return `M${pts.join(" L")} L${W} ${H} L${W} 0 Z`;
}

/** Hand-drawn loop (scribble circle) around a spot. */
function scribble(cx: number, cy: number, rx: number, ry: number): string {
  const pts: string[] = [];
  for (let i = 0; i <= 80; i++) {
    const a = (i / 64) * Math.PI * 2 - 0.6;
    const g = 1 + i * 0.0015;
    pts.push(`${(cx + Math.cos(a) * rx * g).toFixed(1)} ${(cy + Math.sin(a) * ry * g).toFixed(1)}`);
  }
  return `M${pts.join(" L")}`;
}

const Stage: React.FC = () => (
  <AbsoluteFill style={{ background: "radial-gradient(ellipse at 62% 40%, #fff3b0 0%, #ffb52e 22%, #ff4f6d 52%, #6a1fa0 82%, #2a0b45 100%)" }}>
    <AbsoluteFill
      style={{
        background:
          "conic-gradient(from 180deg at 62% -8%, transparent 0deg, rgba(255,255,255,0.32) 6deg, transparent 13deg, transparent 22deg, rgba(255,255,255,0.26) 28deg, transparent 35deg, transparent 330deg, rgba(255,255,255,0.3) 337deg, transparent 344deg)",
        mixBlendMode: "screen",
      }}
    />
  </AbsoluteFill>
);

/** "THE STORY OF" strip of tape, same corner on every thumbnail. */
const Badge: React.FC<{ artist: string }> = ({ artist }) => (
  <div
    style={{
      position: "absolute",
      left: 46,
      top: 40,
      padding: "10px 30px 6px",
      background: "rgba(255,255,255,0.93)",
      boxShadow: "0 6px 14px rgba(0,0,0,0.25)",
      transform: "rotate(-4deg)",
      fontFamily: markerFont,
      fontSize: 46,
      color: INK,
      letterSpacing: 2,
    }}
  >
    THE STORY OF <span style={{ color: RED, fontSize: 64 }}>{artist.toUpperCase()}</span>
  </div>
);

const BigArrow: React.FC<{ x1: number; y1: number; x2: number; y2: number; bend?: number }> = ({ x1, y1, x2, y2, bend = -60 }) => {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2 + bend;
  const ang = Math.atan2(y2 - my, x2 - mx);
  const head = 70;
  const h1 = [x2 - head * Math.cos(ang - 0.5), y2 - head * Math.sin(ang - 0.5)];
  const h2 = [x2 - head * Math.cos(ang + 0.5), y2 - head * Math.sin(ang + 0.5)];
  const d = `M${x1} ${y1} Q${mx} ${my} ${x2} ${y2} M${h1[0]} ${h1[1]} L${x2} ${y2} L${h2[0]} ${h2[1]}`;
  return (
    <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
      <path d={d} fill="none" stroke="#fff" strokeWidth={44} strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke={RED} strokeWidth={26} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

const Sticky: React.FC<{ text: string; left: number; top: number; rot?: number }> = ({ text, left, top, rot = 6 }) => (
  <div
    style={{
      position: "absolute",
      left,
      top,
      width: 330,
      padding: "34px 20px",
      background: YELLOW,
      boxShadow: "0 10px 22px rgba(0,0,0,0.3)",
      transform: `rotate(${rot}deg)`,
      fontFamily: markerFont,
      fontSize: 62,
      lineHeight: 1,
      textAlign: "center",
      color: INK,
    }}
  >
    {text}
  </div>
);

const useDrawing = (els: EpisodeElement[], seed: number) => useMemo(() => buildPage(els, seed, 0, 100, 30).built, [els, seed]);

// ───────────────────────────── split ─────────────────────────────

const Split: React.FC<LongFormThumbVariantProps> = (p) => {
  const before = useDrawing(
    useMemo<EpisodeElement[]>(
      () => [
        { type: p.beforeProp, x: 0.12, y: 0.95, scale: 1.05 },
        { ...p.beforePerson, type: "person", x: 0.3, y: 1.03, scale: 1.45 },
      ],
      [p.beforeProp, p.beforePerson]
    ),
    11
  );
  const after = useDrawing(useMemo<EpisodeElement[]>(() => [{ ...p.person, type: "person", x: 0.75, y: 1.14, scale: 1.75 }], [p.person]), 12);
  const cut = rightOfTear(985, 5);
  return (
    <>
      <AbsoluteFill style={{ filter: "grayscale(1) brightness(0.93) contrast(1.05)" }}>
        <Paper />
        <Drawn built={before} frame={1e6} />
      </AbsoluteFill>
      <AbsoluteFill style={{ clipPath: `path("${cut}")` }}>
        <Stage />
        <AbsoluteFill style={{ filter: "saturate(1.6)" }}>
          <Drawn built={after} frame={1e6} />
        </AbsoluteFill>
      </AbsoluteFill>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <path d={cut} fill="none" stroke="#fbf8ef" strokeWidth={16} />
      </svg>
      <div style={{ position: "absolute", left: 70, top: 175, fontFamily: markerFont, color: "#55504a", fontSize: 130, transform: "rotate(-3deg)" }}>{p.beforeYear}</div>
      <div style={{ position: "absolute", left: 78, top: 325, width: 520, fontFamily: handFont, fontWeight: 700, color: "#55504a", fontSize: 70, lineHeight: 1 }}>{p.beforeLabel}</div>
      <div style={{ position: "absolute", right: 60, top: 40, textAlign: "right", fontFamily: markerFont, lineHeight: 0.95, transform: "rotate(3deg)" }}>
        <div style={{ fontSize: 150, color: YELLOW, ...outline(INK, 16) }}>{p.afterYear}</div>
        <div style={{ fontSize: fit(p.afterLabel, 120, 860), color: "#fff", ...outline(INK, 14) }}>{p.afterLabel}</div>
      </div>
      <BigArrow x1={720} y1={640} x2={1110} y2={620} bend={-120} />
      <Badge artist={p.artist} />
    </>
  );
};

// ───────────────────────────── chalk ─────────────────────────────

const Chalk: React.FC<LongFormThumbVariantProps> = (p) => {
  const crowd = useDrawing(useMemo<EpisodeElement[]>(() => [{ type: "crowd", x: 0.5, y: 1.08, scale: 2.2 }], []), 21);
  const built = useDrawing(
    useMemo<EpisodeElement[]>(
      () => [
        { type: "star", x: 0.55, y: 0.22, scale: 0.6, color: "yellow" },
        { type: "star", x: 0.95, y: 0.5, scale: 0.45, color: "yellow" },
        { ...p.person, type: "person", x: 0.72, y: 1.0, scale: 1.7 },
      ],
      [p.person]
    ),
    22
  );
  return (
    <>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 45%, #2f3b36 0%, #1b2320 70%, #0f1412 100%)" }} />
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 420px 560px at 72% 50%, rgba(255,244,190,0.95), rgba(255,240,170,0.35) 60%, transparent 100%)" }} />
      <AbsoluteFill style={{ filter: "invert(1) hue-rotate(180deg) saturate(1.8) brightness(1.1)" }}>
        <Drawn built={crowd} frame={1e6} />
      </AbsoluteFill>
      <AbsoluteFill style={{ filter: "saturate(1.4)" }}>
        <Drawn built={built} frame={1e6} />
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 80, top: 220, width: 900, fontFamily: markerFont, lineHeight: 1 }}>
        <div style={{ position: "relative", display: "inline-block", fontSize: fit(p.beforeLabel, 92, 1000), color: "#e9efe9", transform: "rotate(-2deg)" }}>
          {p.beforeLabel}
          <svg width="110%" height={120} viewBox="0 0 100 120" preserveAspectRatio="none" style={{ position: "absolute", left: "-5%", top: 0 }}>
            <path d="M2 82 L98 38" stroke={RED} strokeWidth={18} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>
        <div style={{ marginTop: 30, fontSize: fit(p.afterLabel, 210, 1000, true), color: YELLOW, transform: "rotate(-3deg)", textShadow: "0 0 40px rgba(255,216,61,0.45)" }}>{p.afterLabel}</div>
      </div>
      <Badge artist={p.artist} />
    </>
  );
};

// ───────────────────────────── pop ─────────────────────────────

const Pop: React.FC<LongFormThumbVariantProps> = (p) => {
  const built = useDrawing(
    useMemo<EpisodeElement[]>(
      () => [
        { type: p.beforeProp, x: 0.17, y: 0.9, scale: 1.05 },
        { ...p.person, type: "person", x: 0.72, y: 1.04, scale: 1.75 },
      ],
      [p.beforeProp, p.person]
    ),
    31
  );
  const burst = useMemo(() => {
    const n = 24;
    const pts = Array.from({ length: n * 2 }, (_, i) => {
      const a = (i / (n * 2)) * Math.PI * 2;
      const r = i % 2 ? 300 : 470 + rand(i) * 60;
      return `${(1380 + Math.cos(a) * r).toFixed(0)} ${(560 + Math.sin(a) * r).toFixed(0)}`;
    });
    return `M${pts.join(" L")} Z`;
  }, []);
  return (
    <>
      <Paper />
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <path d={burst} fill={YELLOW} opacity={0.9} style={{ mixBlendMode: "multiply" }} />
      </svg>
      <Drawn built={built} frame={1e6} />
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <path d={scribble(325, 830, 210, 230)} fill="none" stroke={RED} strokeWidth={14} strokeLinecap="round" />
      </svg>
      <div style={{ position: "absolute", left: 90, top: 330, fontFamily: markerFont, fontSize: 120, color: INK, transform: "rotate(-5deg)", ...outline("#fbf8ef", 12) }}>FROM THIS…</div>
      <div style={{ position: "absolute", left: 600, top: 150, fontFamily: markerFont, fontSize: 150, color: RED, transform: "rotate(-3deg)", ...outline(INK, 14) }}>TO THIS!</div>
      <BigArrow x1={560} y1={760} x2={1060} y2={700} bend={-170} />
      {p.stat ? <Sticky text={p.stat} left={1520} top={70} rot={7} /> : null}
      <Badge artist={p.artist} />
    </>
  );
};

// ───────────────────────────── torn ─────────────────────────────

const Torn: React.FC<LongFormThumbVariantProps> = (p) => {
  const hole = tearPath(1340, 560, 560, 470, 9);
  const crowd = useDrawing(useMemo<EpisodeElement[]>(() => [{ type: "crowd", x: 0.7, y: 1.08, scale: 2.0 }], []), 41);
  const built = useDrawing(
    useMemo<EpisodeElement[]>(
      () => [
        { type: p.beforeProp, x: 0.15, y: 0.93, scale: 0.85 },
        { ...p.person, type: "person", x: 0.7, y: 1.05, scale: 1.8 },
      ],
      [p.beforeProp, p.person]
    ),
    42
  );
  return (
    <>
      <Stage />
      <AbsoluteFill style={{ filter: "invert(1) hue-rotate(180deg) brightness(1.2)", opacity: 0.85 }}>
        <Drawn built={crowd} frame={1e6} />
      </AbsoluteFill>
      <AbsoluteFill style={{ clipPath: `path(evenodd, "M0 0 H${W} V${H} H0 Z ${hole}")` }}>
        <Paper />
      </AbsoluteFill>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <path d={hole} fill="none" stroke="#efe6cf" strokeWidth={22} style={{ filter: "drop-shadow(0 0 14px rgba(0,0,0,0.55))" }} />
      </svg>
      <AbsoluteFill style={{ filter: "saturate(1.5)" }}>
        <Drawn built={built} frame={1e6} />
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 70, top: 210, width: 640, fontFamily: handFont, fontWeight: 700, fontSize: 82, lineHeight: 1, color: INK, transform: "rotate(-3deg)" }}>{p.beforeLabel}</div>
      <div
        style={{
          position: "absolute",
          left: 60,
          top: 420,
          padding: "14px 34px 8px",
          background: RED,
          transform: "rotate(-5deg)",
          boxShadow: "0 10px 20px rgba(0,0,0,0.3)",
          fontFamily: markerFont,
          fontSize: fit("→ " + p.afterLabel, 112, 900),
          color: "#fff",
          ...outline(INK, 10),
        }}
      >
        → {p.afterLabel}
      </div>
      <Badge artist={p.artist} />
    </>
  );
};

export const LongFormThumbVariant: React.FC<LongFormThumbVariantProps> = (p) => {
  const Body = { split: Split, chalk: Chalk, pop: Pop, torn: Torn }[p.variant];
  return (
    <AbsoluteFill style={{ backgroundColor: "#fbf8ef", overflow: "hidden" }}>
      <AbsoluteFill style={{ width: W, height: H, transform: `scale(${1280 / W})`, transformOrigin: "0 0" }}>
        <Body {...p} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
