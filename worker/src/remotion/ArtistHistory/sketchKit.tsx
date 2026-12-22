// Shared building blocks for the hand-drawn artist-history scenes:
// notebook-paper background, pencil strokes that draw themselves (roughjs),
// handwriting that writes itself, and a reusable sketched person.

import React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import roughModule from "roughjs";
import type { RoughGenerator } from "roughjs/bin/generator.js";
import type { Drawable, Options } from "roughjs/bin/core.js";
import { loadFont } from "@remotion/google-fonts/Caveat";

export const { fontFamily: handFont } = loadFont();

export const PENCIL = "#2a2522";
export const SHADE = "#4a3f36";
export const ACCENT = "#ff6a1a";
export const ACCENT_LINE = "#c4470b";

// Node loads roughjs's CommonJS build and webpack its ESM build; both export
// the same { generator } object, which TS's NodeNext typing only sees under
// .default.
const rough = ((roughModule as unknown as { default?: unknown }).default ?? roughModule) as {
  generator: () => RoughGenerator;
};
export const gen = rough.generator();

// Outlines for big shapes; "fine" for facial detail, where a rough line
// would turn a face into a scribble.
export const outline = (seed: number, extra: Options = {}): Options => ({
  seed,
  stroke: PENCIL,
  strokeWidth: 4,
  roughness: 1.5,
  bowing: 1.2,
  ...extra,
});
export const fine = (seed: number, extra: Options = {}): Options =>
  outline(seed, { strokeWidth: 3, roughness: 0.6, bowing: 0.5, ...extra });
export const shaded = (seed: number, extra: Options = {}): Options =>
  outline(seed, { fill: SHADE, fillStyle: "hachure", hachureGap: 16, fillWeight: 1.6, hachureAngle: -41, ...extra });

// One drawable revealed over [start, end] frames, its sub-paths one after
// another. transform places it (e.g. a person built at the origin).
export interface Stroke {
  drawable: Drawable;
  start: number;
  end: number;
  transform?: string;
}

export const s = (drawable: Drawable, start: number, end: number): Stroke => ({ drawable, start, end });

const SketchPath: React.FC<{ d: string; stroke: string; strokeWidth: number; progress: number; fill?: string }> = ({
  d,
  stroke,
  strokeWidth,
  progress,
  fill,
}) => {
  if (progress <= 0) return null;
  return (
    <path
      d={d}
      pathLength={1}
      strokeDasharray="1 1"
      strokeDashoffset={1 - progress}
      fill={fill && fill !== "none" && progress >= 1 ? fill : "none"}
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
};

const DrawnStroke: React.FC<{ stroke: Stroke; frame: number }> = ({ stroke, frame }) => {
  const paths = gen.toPaths(stroke.drawable);
  const span = (stroke.end - stroke.start) / paths.length;
  return (
    <g transform={stroke.transform}>
      {paths.map((p, i) => {
        const start = stroke.start + i * span;
        const progress = interpolate(frame, [start, start + span], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
        return <SketchPath key={i} d={p.d} stroke={p.stroke} strokeWidth={p.strokeWidth} progress={progress} fill={p.fill} />;
      })}
    </g>
  );
};

// All of a scene's strokes, with a slight displacement so lines read as
// graphite rather than clean vector.
export const Drawing: React.FC<{ strokes: Stroke[]; frame: number; width?: number; height?: number; children?: React.ReactNode }> = ({
  strokes,
  frame,
  width = 1080,
  height = 1920,
  children,
}) => (
  <svg width={width} height={height} style={{ position: "absolute", left: 0, top: 0 }}>
    <defs>
      <filter id="pencil">
        <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves={2} seed={11} result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale={2.5} />
      </filter>
    </defs>
    <g filter="url(#pencil)" opacity={0.9}>
      {strokes.map((st, i) => (
        <DrawnStroke key={i} stroke={st} frame={frame} />
      ))}
      {children}
    </g>
  </svg>
);

export interface Text {
  text: string;
  x: number;
  y: number;
  size: number;
  start: number;
  end: number;
  color?: string;
  rotate?: number;
}

// Handwritten text that "writes" itself left to right.
export const HandText: React.FC<Text & { frame: number }> = ({ text, x, y, size, start, end, frame, color = PENCIL, rotate = 0 }) => {
  const reveal = interpolate(frame, [start, end], [0, 100], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (reveal <= 0) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        fontFamily: handFont,
        fontSize: size,
        fontWeight: 700,
        color,
        whiteSpace: "nowrap",
        transform: `rotate(${rotate}deg)`,
        clipPath: `inset(-20% ${100 - reveal}% -20% -2%)`,
      }}
    >
      {text}
    </div>
  );
};

// Kraft paper: base tone, fibre grain, side creases, vignette.
// Wide-ruled notebook paper: off-white with a faint grain, blue rules
// (27 lines down the page, like 11/32" wide rule on a letter sheet),
// a blank header band, a red margin line and three punched holes.
const RULE_TOP = 250;
const RULE_GAP = 62;
const RULES = Array.from({ length: Math.floor((1920 - RULE_TOP) / RULE_GAP) + 1 }, (_, i) => RULE_TOP + i * RULE_GAP);
const HOLES = [330, 960, 1590];

export const NotebookPaper: React.FC = () => (
  <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
    <defs>
      <filter id="grain">
        <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves={3} seed={7} />
        <feColorMatrix type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.42  0 0 0 0 0.35  0 0 0 0.12 0" />
      </filter>
      <radialGradient id="vignette" cx="50%" cy="48%" r="75%">
        <stop offset="65%" stopColor="#3a2c1f" stopOpacity={0} />
        <stop offset="100%" stopColor="#3a2c1f" stopOpacity={0.22} />
      </radialGradient>
      <radialGradient id="hole" cx="45%" cy="40%" r="60%">
        <stop offset="0%" stopColor="#3a2c1f" />
        <stop offset="100%" stopColor="#1e150d" />
      </radialGradient>
    </defs>
    <rect width="1080" height="1920" fill="#fbf8ef" />
    <rect width="1080" height="1920" filter="url(#grain)" />
    {RULES.map((y) => (
      <line key={y} x1="0" y1={y} x2="1080" y2={y} stroke="#8fb3d9" strokeWidth={2.5} opacity={0.75} />
    ))}
    <line x1="150" y1="0" x2="150" y2="1920" stroke="#e07a7a" strokeWidth={3} opacity={0.8} />
    {HOLES.map((y) => (
      <g key={y}>
        <circle cx={40} cy={y} r={22} fill="url(#hole)" />
        <circle cx={40} cy={y} r={22} fill="none" stroke="#d8d2c2" strokeWidth={2} />
      </g>
    ))}
    <rect width="1080" height="1920" fill="url(#vignette)" />
  </svg>
);

// Paper background plus a slow camera push-in over the scene.
export const SceneFrame: React.FC<{ frame: number; totalFrames: number; children: React.ReactNode }> = ({ frame, totalFrames, children }) => {
  const camera = interpolate(frame, [0, totalFrames], [1, 1.07]);
  return (
    <AbsoluteFill style={{ backgroundColor: "#fbf8ef" }}>
      <NotebookPaper />
      <AbsoluteFill style={{ transform: `scale(${camera})`, transformOrigin: "50% 45%" }}>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
};

// A sketched person from the head down to the waist, built around the
// head's centre at (0, 0) and placed at x/y. Arms are left to each scene,
// since they're what the person is doing. The torso bottom sits at y + 420.
// Returns strokes starting at `start` and lasting about 50 frames.
export interface PersonOptions {
  x: number;
  y: number;
  start: number;
  seed: number;
  hair: "short" | "cap";
  expression: "smile" | "surprised";
  headphones?: boolean;
  stubble?: boolean;
  hoodie?: boolean;
}

export function person(o: PersonOptions): Stroke[] {
  const t = o.start;
  const k = o.seed;
  const strokes: Stroke[] = [
    s(gen.path("M-68 -45 C-70 -110 70 -110 70 -45 L67 5 C63 65 35 92 0 94 C-35 92 -63 65 -67 5 Z", fine(k, { strokeWidth: 4 })), t, t + 10),
    s(gen.path("M-67 -24 C-86 -30 -88 14 -68 22", fine(k + 1)), t + 10, t + 12),
    s(gen.path("M67 -24 C86 -30 88 14 68 22", fine(k + 2)), t + 11, t + 13),
  ];
  if (o.hair === "cap") {
    strokes.push(
      s(gen.path("M-73 -38 C-76 -128 76 -128 73 -38 Z", fine(k + 3, { fill: PENCIL, fillStyle: "hachure", hachureGap: 7, fillWeight: 2, hachureAngle: 30 })), t + 12, t + 20),
      s(gen.path("M-73 -38 Q0 -28 120 -40 Q60 -56 20 -50", fine(k + 4, { strokeWidth: 4 })), t + 20, t + 23)
    );
  } else {
    strokes.push(
      s(
        gen.path(
          "M-74 -32 C-84 -100 -48 -134 0 -136 C50 -134 86 -100 74 -32 C66 -64 50 -82 32 -86 C12 -72 -18 -72 -38 -86 C-54 -78 -68 -58 -74 -32 Z",
          fine(k + 3, { fill: PENCIL, fillStyle: "hachure", hachureGap: 6, fillWeight: 2, hachureAngle: 70 })
        ),
        t + 12,
        t + 22
      )
    );
  }
  const face = t + 23;
  if (o.expression === "surprised") {
    strokes.push(
      s(gen.path("M-46 -36 Q-30 -52 -14 -42", fine(k + 5, { strokeWidth: 5 })), face, face + 2),
      s(gen.path("M14 -42 Q30 -52 46 -36", fine(k + 6, { strokeWidth: 5 })), face + 1, face + 3),
      s(gen.ellipse(-28, -12, 28, 19, fine(k + 7)), face + 2, face + 4),
      s(gen.ellipse(28, -12, 28, 19, fine(k + 8)), face + 3, face + 5),
      s(gen.circle(-28, -12, 9, fine(k + 9, { fill: PENCIL, fillStyle: "solid" })), face + 4, face + 5),
      s(gen.circle(28, -12, 9, fine(k + 10, { fill: PENCIL, fillStyle: "solid" })), face + 4, face + 5),
      s(gen.path("M1 -6 L-8 26 Q0 32 10 26", fine(k + 11)), face + 5, face + 7),
      s(gen.ellipse(0, 56, 26, 22, fine(k + 12, { fill: PENCIL, fillStyle: "hachure", hachureGap: 4 })), face + 7, face + 9)
    );
  } else {
    strokes.push(
      s(gen.path("M-44 -32 Q-29 -41 -14 -36", fine(k + 5, { strokeWidth: 5 })), face, face + 2),
      s(gen.path("M14 -36 Q29 -41 44 -32", fine(k + 6, { strokeWidth: 5 })), face + 1, face + 3),
      s(gen.ellipse(-28, -13, 26, 13, fine(k + 7)), face + 2, face + 4),
      s(gen.ellipse(28, -13, 26, 13, fine(k + 8)), face + 3, face + 5),
      s(gen.circle(-27, -12, 8, fine(k + 9, { fill: PENCIL, fillStyle: "solid" })), face + 4, face + 5),
      s(gen.circle(29, -12, 8, fine(k + 10, { fill: PENCIL, fillStyle: "solid" })), face + 4, face + 5),
      s(gen.path("M1 -6 L-8 26 Q0 32 10 26", fine(k + 11)), face + 5, face + 7),
      s(gen.path("M-22 52 Q0 64 22 52", fine(k + 12, { strokeWidth: 3.5 })), face + 7, face + 9)
    );
  }
  const body = face + 9;
  // Cheek shading
  for (let i = 0; i < 5; i++) {
    strokes.push(s(gen.line(48 + i * 3, 12 + i * 14, 58 + i * 2, 30 + i * 14, fine(k + 13 + i, { strokeWidth: 2 })), body + i * 0.4, body + 1 + i * 0.4));
  }
  if (o.stubble) {
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.15 + (0.7 * i) / 8);
      const px = Math.cos(a) * 52;
      const py = 40 + Math.sin(a) * 42;
      strokes.push(s(gen.line(px, py, px + 3, py + 7, fine(k + 20 + i, { strokeWidth: 2 })), body + 2, body + 4));
    }
  }
  if (o.headphones) {
    strokes.push(
      s(gen.path("M-84 -6 C-96 -150 96 -150 84 -6", outline(k + 30, { strokeWidth: 7 })), body + 4, body + 8),
      s(gen.rectangle(-104, -34, 30, 64, fine(k + 31, { fill: PENCIL, fillStyle: "hachure", hachureGap: 5 })), body + 8, body + 10),
      s(gen.rectangle(74, -34, 30, 64, fine(k + 32, { fill: PENCIL, fillStyle: "hachure", hachureGap: 5 })), body + 9, body + 11)
    );
  }
  const torso = body + 11;
  strokes.push(
    s(gen.line(-18, 90, -20, 122, fine(k + 40)), torso, torso + 1),
    s(gen.line(18, 90, 20, 122, fine(k + 41)), torso, torso + 1),
    s(
      gen.path(
        "M-20 118 C-60 124 -102 132 -128 152 L-148 420 L148 420 L128 152 C102 132 60 124 20 118",
        outline(k + 42, { fill: SHADE, fillStyle: "hachure", hachureGap: o.hoodie ? 14 : 24, fillWeight: 1.3, hachureAngle: -41 })
      ),
      torso + 1,
      torso + 11
    ),
    s(gen.path("M-20 118 Q0 140 20 118", fine(k + 43)), torso + 11, torso + 12)
  );
  if (o.hoodie) {
    strokes.push(
      s(gen.path("M-60 128 Q0 176 60 128", fine(k + 44, { strokeWidth: 3.5 })), torso + 12, torso + 14),
      s(gen.line(-14, 150, -18, 230, fine(k + 45, { strokeWidth: 2.5 })), torso + 14, torso + 15),
      s(gen.line(14, 150, 18, 230, fine(k + 46, { strokeWidth: 2.5 })), torso + 14, torso + 15),
      s(gen.path("M-70 300 L70 300 L80 380 L-80 380 Z", fine(k + 47)), torso + 15, torso + 17)
    );
  }
  return strokes.map((st) => ({ ...st, transform: `translate(${o.x} ${o.y})` }));
}

// Page-turn transition for the outgoing scene: over the last `turnFrames`
// of a `durationInFrames`-long scene, the page swings away around its left
// edge like a book page, darkening as it bends, uncovering whatever is
// rendered underneath (the next scene, which starts during the turn).
export const PageTurn: React.FC<{
  frame: number;
  durationInFrames: number;
  turnFrames: number;
  children: React.ReactNode;
}> = ({ frame, durationInFrames, turnFrames, children }) => {
  const t = interpolate(frame, [durationInFrames - turnFrames, durationInFrames], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  if (t >= 1) return null;
  const eased = t * t * (3 - 2 * t);
  const angle = -175 * eased;
  return (
    <AbsoluteFill style={{ perspective: 2600 }}>
      <AbsoluteFill
        style={{
          transformOrigin: "0% 50%",
          transform: `rotateY(${angle}deg)`,
          transformStyle: "preserve-3d",
          boxShadow: t > 0 ? `${-30 * eased}px 0 ${60 * eased}px rgba(0,0,0,${0.5 * Math.sin(Math.PI * t)})` : undefined,
        }}
      >
        <AbsoluteFill style={{ backfaceVisibility: "hidden" }}>
          {children}
          {/* Shading across the page as it bends away from the light */}
          <AbsoluteFill
            style={{
              background: `linear-gradient(to left, rgba(0,0,0,${0.55 * eased}) 0%, rgba(0,0,0,${0.15 * eased}) 45%, rgba(255,255,255,${0.12 * eased}) 100%)`,
            }}
          />
        </AbsoluteFill>
        {/* The back of the page: plain notebook paper */}
        <AbsoluteFill style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)", backgroundColor: "#ece6d6" }}>
          <AbsoluteFill style={{ background: `linear-gradient(to right, rgba(0,0,0,0.35), rgba(0,0,0,0.05))` }} />
        </AbsoluteFill>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
