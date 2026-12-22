// Scene 2 of the Bad Bunny artist-history test: "DJ Luian hears it and
// signs him to Hear This Music." Luian at his mixing desk, headphones on, hears
// "Diles" through the speakers; then a record contract slides in and gets
// signed. Drawn with sketchKit.tsx.

import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { ACCENT, ACCENT_LINE, Drawing, HandText, SceneFrame, fine, gen, outline, person, s, shaded, type Stroke, type Text } from "./sketchKit.js";

export const LABEL_SIGNING_FRAMES = 195;

// A music note with its stem rising from (x, y).
const note = (x: number, y: number, seed: number, start: number): Stroke[] => [
  s(gen.ellipse(x - 10, y, 26, 18, fine(seed, { stroke: ACCENT_LINE, fill: ACCENT, fillStyle: "solid" })), start, start + 2),
  s(gen.path(`M${x + 2} ${y} L${x + 2} ${y - 52} L${x + 26} ${y - 40}`, fine(seed + 1, { stroke: ACCENT_LINE, strokeWidth: 3.5 })), start + 2, start + 5),
];

// Speaker cabinet with woofer and tweeter.
const speaker = (x: number, seed: number, start: number): Stroke[] => [
  s(gen.rectangle(x, 700, 150, 270, shaded(seed, { hachureGap: 26 })), start, start + 10),
  s(gen.circle(x + 75, 890, 110, fine(seed + 1, { strokeWidth: 3.5 })), start + 10, start + 14),
  s(gen.circle(x + 75, 890, 40, fine(seed + 2, { fill: "#2a2522", fillStyle: "hachure", hachureGap: 5 })), start + 14, start + 16),
  s(gen.circle(x + 75, 760, 44, fine(seed + 3, { strokeWidth: 3 })), start + 16, start + 18),
];

const STROKES: Stroke[] = [
  ...speaker(100, 101, 18),
  ...speaker(830, 111, 24),

  // DJ Luian: cap, headphones, stubble, hoodie — surprised
  ...person({ x: 540, y: 640, start: 38, seed: 200, hair: "cap", expression: "surprised", headphones: true, stubble: true, hoodie: true }),

  // Both hands down on the mixing desk
  s(gen.path("M412 792 C380 850 352 940 346 1000 L376 1068", outline(301)), 92, 95),
  s(gen.path("M440 842 C416 900 392 960 386 1000 L412 1066", outline(302)), 92, 95),
  s(gen.ellipse(392, 1074, 66, 30, fine(303, { strokeWidth: 3.5 })), 95, 97),
  s(gen.path("M668 792 C700 850 728 940 734 1000 L704 1068", outline(304)), 94, 97),
  s(gen.path("M640 842 C664 900 688 960 694 1000 L668 1066", outline(305)), 94, 97),
  s(gen.ellipse(688, 1074, 66, 30, fine(306, { strokeWidth: 3.5 })), 97, 99),

  // Mixing desk with knobs and faders
  s(gen.rectangle(60, 1080, 960, 170, shaded(311, { hachureGap: 22 })), 60, 80),
  ...Array.from({ length: 10 }, (_, i) => s(gen.circle(150 + i * 85, 1112, 24, fine(320 + i, { strokeWidth: 2.5 })), 80 + i * 0.6, 82 + i * 0.6)),
  ...Array.from({ length: 10 }, (_, i) => s(gen.line(150 + i * 85, 1150, 150 + i * 85, 1228, fine(340 + i, { strokeWidth: 2.5 })), 84 + i * 0.5, 86 + i * 0.5)),
  ...Array.from({ length: 10 }, (_, i) =>
    s(gen.rectangle(138 + i * 85, 1160 + ((i * 37) % 50), 24, 14, fine(360 + i, { fill: "#2a2522", fillStyle: "solid" })), 88 + i * 0.4, 89 + i * 0.4)
  ),

  // Sound waves coming out of both speakers, and music notes
  ...[44, 78, 112].map((r, i) => s(gen.arc(255, 830, r * 2, r * 2, -0.6, 0.6, false, fine(380 + i, { stroke: ACCENT_LINE, strokeWidth: 3.5 })), 98 + i * 3, 101 + i * 3)),
  ...[44, 78, 112].map((r, i) =>
    s(gen.arc(825, 830, r * 2, r * 2, Math.PI - 0.6, Math.PI + 0.6, false, fine(390 + i, { stroke: ACCENT_LINE, strokeWidth: 3.5 })), 99 + i * 3, 102 + i * 3)
  ),
  ...note(300, 600, 401, 104),
  ...note(790, 580, 403, 107),
  ...note(250, 480, 405, 110),
];

const TEXTS: Text[] = [
  { text: "DJ Luian heard it...", x: 150, y: 250, size: 84, start: 2, end: 22, rotate: -2 },
  { text: "“Diles” ♪", x: 640, y: 430, size: 70, start: 98, end: 108, color: ACCENT, rotate: 5 },
  { text: "...and signed him to Hear This Music.", x: 80, y: 1590, size: 66, start: 150, end: 176, rotate: -1 },
];

// The contract, drawn in its own 420x560 space so it can slide in as one piece.
const CONTRACT_STROKES: Stroke[] = [
  s(gen.rectangle(8, 8, 404, 544, outline(501, { strokeWidth: 3.5 })), 116, 124),
  ...[0, 1, 2, 3, 4].map((i) => s(gen.line(40, 190 + i * 38, 380 - ((i * 53) % 90), 190 + i * 38, fine(510 + i, { strokeWidth: 2.5 })), 126 + i * 2, 128 + i * 2)),
  s(gen.line(40, 470, 380, 470, fine(520, { strokeWidth: 3 })), 138, 141),
  s(gen.path("M40 430 L60 455 M60 430 L40 455", fine(521, { strokeWidth: 3 })), 140, 142),
];

const CONTRACT_TEXTS: Text[] = [
  { text: "RECORD DEAL", x: 40, y: 30, size: 62, start: 120, end: 128 },
  { text: "Hear This Music", x: 40, y: 104, size: 44, start: 126, end: 134 },
  { text: "Benito", x: 80, y: 392, size: 74, start: 144, end: 162, color: ACCENT, rotate: -6 },
];

export const LabelSigningScene: React.FC<{ totalFrames: number }> = ({ totalFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const slide = spring({ frame: frame - 112, fps, config: { damping: 16, stiffness: 120 } });
  const contractX = interpolate(slide, [0, 1], [760, 0]);

  return (
    <SceneFrame frame={frame} totalFrames={totalFrames}>
      <Drawing strokes={STROKES} frame={frame} />
      {TEXTS.map((t, i) => (
        <HandText key={i} {...t} frame={frame} />
      ))}

      {frame >= 112 && (
        <div
          style={{
            position: "absolute",
            left: 540,
            top: 930,
            width: 420,
            height: 560,
            transform: `translateX(${contractX}px) rotate(-4deg)`,
            backgroundColor: "#f1e6cf",
            boxShadow: "0 18px 40px rgba(0,0,0,0.35)",
          }}
        >
          <Drawing strokes={CONTRACT_STROKES} frame={frame} width={420} height={560} />
          {CONTRACT_TEXTS.map((t, i) => (
            <HandText key={i} {...t} frame={frame} />
          ))}
        </div>
      )}
    </SceneFrame>
  );
};
