// Scene 3 of the Bad Bunny artist-history test: "2018 — 'I Like It' hits
// #1 on the Billboard Hot 100." A hand-drawn chart whose line climbs from
// the bottom to #1, where a flag gets planted. In the real video the
// "I Like It" song hit and music video clip come in at the #1 moment.
// Drawn with sketchKit.tsx.

import React from "react";
import { useCurrentFrame } from "remotion";
import { ACCENT, ACCENT_LINE, Drawing, HandText, SceneFrame, fine, gen, outline, s, type Stroke, type Text } from "./sketchKit.js";

export const HOT_HUNDRED_FRAMES = 180;

const PEAK: [number, number] = [900, 578];

const CLIMB: [number, number][] = [
  [200, 1230], [260, 1196], [320, 1150], [380, 1172], [440, 1050], [500, 1082], [560, 930],
  [620, 962], [680, 800], [740, 832], [800, 660], [860, 612], PEAK,
];

const STROKES: Stroke[] = [
  // Chart board and axes
  s(gen.rectangle(90, 420, 900, 920, outline(601, { strokeWidth: 3.5 })), 8, 22),
  s(gen.line(190, 560, 190, 1250, outline(602)), 22, 28),
  s(gen.line(190, 1250, 950, 1250, outline(603)), 26, 32),
  ...[0, 1, 2, 3, 4].map((i) => s(gen.line(178, 580 + i * 167, 202, 580 + i * 167, fine(610 + i, { strokeWidth: 2.5 })), 30 + i, 32 + i)),
  // Light grid lines
  ...[0, 1, 2, 3].map((i) =>
    s(gen.line(205, 580 + i * 167, 940, 580 + i * 167, fine(620 + i, { strokeWidth: 1.5, stroke: "#6b5a49" })), 32 + i, 38 + i)
  ),

  // The climb to #1, then dots on each week
  s(gen.linearPath(CLIMB, outline(630, { stroke: ACCENT_LINE, strokeWidth: 7, roughness: 1 })), 40, 100),
  ...CLIMB.map(([x, y], i) => s(gen.circle(x, y, 14, fine(640 + i, { stroke: ACCENT_LINE, fill: ACCENT, fillStyle: "solid" })), 44 + i * 4.6, 46 + i * 4.6)),

  // Flag planted at the top, burst lines around it
  s(gen.line(PEAK[0], PEAK[1], PEAK[0], PEAK[1] - 120, outline(660, { strokeWidth: 5 })), 100, 104),
  s(
    gen.polygon(
      [
        [PEAK[0], PEAK[1] - 120],
        [PEAK[0] - 80, PEAK[1] - 96],
        [PEAK[0], PEAK[1] - 72],
      ],
      outline(661, { stroke: ACCENT_LINE, fill: ACCENT, fillStyle: "hachure", hachureGap: 5, fillWeight: 2.5 })
    ),
    104,
    108
  ),
  ...Array.from({ length: 8 }, (_, i) => {
    const a = (Math.PI * 2 * i) / 8 + 0.3;
    return s(
      gen.line(PEAK[0] + Math.cos(a) * 34, PEAK[1] + Math.sin(a) * 34, PEAK[0] + Math.cos(a) * 64, PEAK[1] + Math.sin(a) * 64, fine(670 + i, { stroke: ACCENT_LINE, strokeWidth: 3.5 })),
      108 + i * 0.6,
      110 + i * 0.6
    );
  }),
];

const TEXTS: Text[] = [
  { text: "2018...", x: 150, y: 250, size: 90, start: 2, end: 14, rotate: -2 },
  { text: "BILLBOARD HOT 100", x: 130, y: 436, size: 58, start: 12, end: 28 },
  { text: "#100", x: 100, y: 1222, size: 38, start: 30, end: 34 },
  { text: "#50", x: 116, y: 890, size: 38, start: 32, end: 36 },
  { text: "#1", x: 134, y: 556, size: 38, start: 34, end: 38 },
  { text: "#1", x: 640, y: 470, size: 120, start: 106, end: 114, color: ACCENT, rotate: -8 },
  { text: "“I Like It”", x: 230, y: 1350, size: 84, start: 118, end: 130, color: ACCENT, rotate: -2 },
  { text: "Cardi B · Bad Bunny · J Balvin", x: 230, y: 1450, size: 50, start: 128, end: 142 },
  { text: "...#1 on the Billboard Hot 100.", x: 110, y: 1590, size: 70, start: 146, end: 170, rotate: -1 },
];

export const HotHundredScene: React.FC<{ totalFrames: number }> = ({ totalFrames }) => {
  const frame = useCurrentFrame();
  return (
    <SceneFrame frame={frame} totalFrames={totalFrames}>
      <Drawing strokes={STROKES} frame={frame} />
      {TEXTS.map((t, i) => (
        <HandText key={i} {...t} frame={frame} />
      ))}
    </SceneFrame>
  );
};
