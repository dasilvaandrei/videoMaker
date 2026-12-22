// The remaining Bad Bunny artist-history scenes (the grocery bag, studio
// and Hot 100 scenes have their own files): the opening hook, the split,
// Christmas Eve, the takeover montage, the reunion and the end card. Plus
// SongHit, the clip of the real music video shown in a taped-on frame.
// Drawn with sketchKit.tsx.

import React from "react";
import { AbsoluteFill, OffthreadVideo, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ACCENT, ACCENT_LINE, Drawing, HandText, SceneFrame, fine, gen, handFont, outline, person, s, shaded, type Stroke, type Text } from "./sketchKit.js";

const MEDIA = "artist-history/bad-bunny";

const Scene: React.FC<{ strokes: Stroke[]; texts: Text[]; totalFrames: number; children?: React.ReactNode }> = ({
  strokes,
  texts,
  totalFrames,
  children,
}) => {
  const frame = useCurrentFrame();
  return (
    <SceneFrame frame={frame} totalFrames={totalFrames}>
      <Drawing strokes={strokes} frame={frame} />
      {texts.map((t, i) => (
        <HandText key={i} {...t} frame={frame} />
      ))}
      {children}
    </SceneFrame>
  );
};

// ── Scene 0: hook ────────────────────────────────────────────────────────
// Benito and DJ Luian shaking hands, then the page tears between them.

const TEAR = "M540 0 L520 160 L556 300 L512 470 L560 640 L522 800 L566 980 L516 1140 L554 1320 L520 1500 L548 1680 L530 1920";

const HOOK_STROKES: Stroke[] = [
  ...person({ x: 330, y: 760, start: 4, seed: 700, hair: "short", expression: "smile" }),
  ...person({ x: 750, y: 760, start: 10, seed: 760, hair: "cap", expression: "smile", stubble: true, hoodie: true }),
  s(gen.path("M458 912 C500 970 520 1000 530 1020", outline(801)), 62, 66),
  s(gen.path("M440 960 C470 1010 494 1040 512 1048", outline(802)), 62, 66),
  s(gen.path("M622 912 C580 970 560 1000 550 1020", outline(803)), 64, 68),
  s(gen.path("M640 960 C610 1010 586 1040 568 1048", outline(804)), 64, 68),
  s(gen.ellipse(540, 1036, 84, 44, fine(805, { strokeWidth: 3.5 })), 68, 72),
];

const HOOK_TEXTS: Text[] = [
  { text: "Bad Bunny", x: 225, y: 1230, size: 60, start: 70, end: 78 },
  { text: "DJ Luian", x: 655, y: 1230, size: 60, start: 74, end: 82 },
  { text: "the man who discovered him", x: 560, y: 1310, size: 38, start: 80, end: 92 },
];

const TornHalf: React.FC<{ side: "left" | "right"; split: number; children: React.ReactNode }> = ({ side, split, children }) => {
  const dir = side === "left" ? -1 : 1;
  const clip = side === "left" ? `path('${TEAR} L0 1920 L0 0 Z')` : `path('${TEAR} L1080 1920 L1080 0 Z')`;
  return (
    <AbsoluteFill
      style={{
        clipPath: clip,
        transform: `translateX(${dir * split * 110}px) rotate(${dir * split * 3}deg)`,
        transformOrigin: side === "left" ? "0% 100%" : "100% 100%",
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

export const HookScene: React.FC<{ totalFrames: number }> = ({ totalFrames }) => {
  const frame = useCurrentFrame();
  const split = interpolate(frame, [100, 122], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const eased = split * split * (3 - 2 * split);
  const page = <Scene strokes={HOOK_STROKES} texts={HOOK_TEXTS} totalFrames={totalFrames} />;
  const after = interpolate(frame, [128, 150], [0, 100], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ backgroundColor: "#2b2017" }}>
      {eased <= 0 ? (
        page
      ) : (
        <>
          <TornHalf side="left" split={eased}>
            {page}
          </TornHalf>
          <TornHalf side="right" split={eased}>
            {page}
          </TornHalf>
          <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
            <path d={TEAR} transform={`translate(${-eased * 110} 0)`} stroke="#f1e6cf" strokeWidth={7} fill="none" />
            <path d={TEAR} transform={`translate(${eased * 110} 0)`} stroke="#f1e6cf" strokeWidth={7} fill="none" />
          </svg>
        </>
      )}
      {after > 0 && (
        <div
          style={{
            position: "absolute",
            top: 260,
            width: "100%",
            textAlign: "center",
            fontFamily: handFont,
            fontWeight: 700,
            fontSize: 92,
            color: ACCENT,
            transform: "rotate(-3deg)",
            clipPath: `inset(-20% ${100 - after}% -20% 0%)`,
            textShadow: "0 4px 14px rgba(0,0,0,0.6)",
          }}
        >
          7 years later...
        </div>
      )}
    </AbsoluteFill>
  );
};

// ── Scene 4: the split ───────────────────────────────────────────────────
// An Instagram-style post: "Ya no soy parte de Hear This Music", and the
// label's name gets scribbled out.

const SPLIT_STROKES: Stroke[] = [
  // Phone
  s(gen.rectangle(250, 420, 580, 980, outline(901, { strokeWidth: 5 })), 4, 16),
  s(gen.rectangle(280, 470, 520, 860, fine(902, { strokeWidth: 2.5 })), 14, 20),
  // Post header: avatar
  s(gen.circle(340, 530, 64, fine(903, { strokeWidth: 3 })), 20, 23),
  // Post image box with the "Hear This Music" logo
  s(gen.rectangle(300, 590, 480, 400, fine(904, { strokeWidth: 3 })), 24, 30),
  s(gen.circle(540, 760, 210, outline(905, { strokeWidth: 4 })), 30, 36),
  // Scribble-out over the label name
  s(gen.linearPath([[360, 900], [720, 880], [370, 930], [730, 910], [380, 955], [715, 940]], outline(906, { stroke: ACCENT_LINE, strokeWidth: 7, roughness: 2 })), 72, 84),
  // Heart / comment icons
  s(gen.path("M320 1030 c-14 -18 -38 -6 -26 14 l26 24 l26 -24 c12 -20 -12 -32 -26 -14 z", fine(907, { strokeWidth: 3 })), 40, 43),
  s(gen.circle(420, 1038, 40, fine(908, { strokeWidth: 3 })), 43, 45),
  // Caption lines under the post
  ...[0, 1].map((i) => s(gen.line(300, 1200 + i * 34, 760 - i * 120, 1200 + i * 34, fine(910 + i, { strokeWidth: 2 })), 60 + i * 3, 63 + i * 3)),
];

const SPLIT_TEXTS: Text[] = [
  { text: "badbunnypr", x: 390, y: 505, size: 42, start: 21, end: 26 },
  { text: "HTM", x: 470, y: 700, size: 110, start: 34, end: 40 },
  { text: "Hear This Music", x: 380, y: 880, size: 56, start: 38, end: 46 },
  { text: "“Ya no soy parte de", x: 300, y: 1080, size: 50, start: 46, end: 56 },
  { text: "Hear This Music”", x: 300, y: 1135, size: 50, start: 54, end: 62 },
  { text: "“I'm no longer part of Hear This Music.”", x: 70, y: 1470, size: 52, start: 88, end: 112, color: ACCENT_LINE, rotate: -1 },
  { text: "“I produce all my music.”", x: 200, y: 1560, size: 58, start: 140, end: 160, rotate: -1 },
];

export const SplitScene: React.FC<{ totalFrames: number }> = ({ totalFrames }) => (
  <Scene strokes={SPLIT_STROKES} texts={SPLIT_TEXTS} totalFrames={totalFrames} />
);

// ── Scene 5: Christmas Eve 2018 ──────────────────────────────────────────
// A sketched Christmas tree with a wrapped album under it: X 100PRE.

const TREE = (x: number, y: number): Stroke[] => [
  s(gen.polygon([[x, y], [x - 120, y + 170], [x + 120, y + 170]], shaded(1001, { hachureGap: 14, hachureAngle: 60 })), 6, 14),
  s(gen.polygon([[x, y + 110], [x - 170, y + 330], [x + 170, y + 330]], shaded(1002, { hachureGap: 14, hachureAngle: 60 })), 12, 20),
  s(gen.polygon([[x, y + 260], [x - 220, y + 520], [x + 220, y + 520]], shaded(1003, { hachureGap: 14, hachureAngle: 60 })), 18, 28),
  s(gen.rectangle(x - 34, y + 520, 68, 80, shaded(1004, { hachureGap: 8 })), 26, 30),
  s(gen.path(`M${x} ${y - 70} l18 46 l48 2 l-38 30 l14 46 l-42 -28 l-42 28 l14 -46 l-38 -30 l48 -2 z`, fine(1005, { stroke: ACCENT_LINE, fill: ACCENT, fillStyle: "hachure", hachureGap: 5 })), 30, 36),
  ...[[-60, 170], [70, 230], [-100, 380], [40, 330], [120, 450], [-150, 480]].map(([dx, dy], i) =>
    s(gen.circle(x + dx, y + dy, 26, fine(1010 + i, { stroke: ACCENT_LINE, fill: ACCENT, fillStyle: "solid" })), 36 + i, 37 + i)
  ),
];

const XMAS_STROKES: Stroke[] = [
  ...TREE(540, 470),
  // Wrapped album under the tree, ribbon and bow
  s(gen.rectangle(330, 1110, 420, 300, outline(1020, { strokeWidth: 4.5 })), 46, 56),
  s(gen.line(540, 1110, 540, 1410, fine(1021, { stroke: ACCENT_LINE, strokeWidth: 8 })), 56, 60),
  s(gen.line(330, 1260, 750, 1260, fine(1022, { stroke: ACCENT_LINE, strokeWidth: 8 })), 58, 62),
  s(gen.path("M540 1110 C480 1040 440 1100 540 1110 C640 1100 600 1040 540 1110", fine(1023, { stroke: ACCENT_LINE, strokeWidth: 6 })), 62, 66),
];

const XMAS_TEXTS: Text[] = [
  { text: "Dec 24, 2018", x: 330, y: 250, size: 84, start: 2, end: 14, rotate: -2 },
  { text: "X 100PRE", x: 372, y: 1150, size: 80, start: 66, end: 76 },
  { text: "debut album", x: 420, y: 1320, size: 44, start: 74, end: 82 },
  { text: "new label: Rimas", x: 260, y: 1560, size: 72, start: 96, end: 116, color: ACCENT_LINE, rotate: -2 },
];

export const ChristmasScene: React.FC<{ totalFrames: number }> = ({ totalFrames }) => (
  <Scene strokes={XMAS_STROKES} texts={XMAS_TEXTS} totalFrames={totalFrames} />
);

// ── Scene 6: the takeover ────────────────────────────────────────────────
// A record and a globe, with the two milestones written and ticked.

const TAKEOVER_STROKES: Stroke[] = [
  s(gen.circle(300, 620, 300, outline(1101, { strokeWidth: 4.5 })), 6, 14),
  s(gen.circle(300, 620, 200, fine(1102, { strokeWidth: 2 })), 14, 17),
  s(gen.circle(300, 620, 70, fine(1103, { stroke: ACCENT_LINE, fill: ACCENT, fillStyle: "solid" })), 17, 19),
  s(gen.circle(780, 620, 300, outline(1104, { strokeWidth: 4.5 })), 60, 68),
  s(gen.ellipse(780, 620, 140, 300, fine(1105, { strokeWidth: 2.5 })), 68, 71),
  s(gen.line(630, 620, 930, 620, fine(1106, { strokeWidth: 2.5 })), 71, 73),
  s(gen.path("M650 530 Q780 560 910 530 M650 710 Q780 680 910 710", fine(1107, { strokeWidth: 2.5 })), 73, 76),
  s(gen.linearPath([[120, 1030], [140, 1060], [180, 1000]], outline(1110, { stroke: ACCENT_LINE, strokeWidth: 6 })), 40, 44),
  s(gen.linearPath([[120, 1230], [140, 1260], [180, 1200]], outline(1111, { stroke: ACCENT_LINE, strokeWidth: 6 })), 96, 100),
];

const TAKEOVER_TEXTS: Text[] = [
  { text: "2020...", x: 150, y: 250, size: 90, start: 2, end: 12, rotate: -2 },
  { text: "First all-Spanish album", x: 200, y: 990, size: 62, start: 20, end: 34 },
  { text: "#1 on the Billboard 200", x: 200, y: 1060, size: 62, start: 30, end: 42, color: ACCENT_LINE },
  { text: "Most-streamed artist", x: 200, y: 1190, size: 62, start: 76, end: 88 },
  { text: "on the planet", x: 200, y: 1260, size: 62, start: 86, end: 96, color: ACCENT_LINE },
];

export const TakeoverScene: React.FC<{ totalFrames: number }> = ({ totalFrames }) => (
  <Scene strokes={TAKEOVER_STROKES} texts={TAKEOVER_TEXTS} totalFrames={totalFrames} />
);

// ── Scene 7: the reunion ─────────────────────────────────────────────────
// A stage with crowd heads; both of them on stage, the apology written above.

const CROWD: Stroke[] = Array.from({ length: 13 }, (_, i) =>
  s(gen.path(`M${40 + i * 80} 1560 a40 46 0 0 1 80 0`, fine(1200 + i, { fill: "#2a2522", fillStyle: "hachure", hachureGap: 6 })), 6 + i * 0.6, 8 + i * 0.6)
);

const REUNION_STROKES: Stroke[] = [
  s(gen.rectangle(60, 1240, 960, 90, shaded(1220, { hachureGap: 14 })), 2, 10),
  ...[180, 540, 900].map((x, i) =>
    s(gen.polygon([[x - 30, 380], [x + 30, 380], [x + 170, 1240], [x - 170, 1240]], fine(1230 + i, { stroke: "#a77a45", strokeWidth: 2, fill: "#e8c58c", fillStyle: "hachure", hachureGap: 22, fillWeight: 1 })), 10 + i * 2, 16 + i * 2)
  ),
  ...CROWD,
  ...person({ x: 330, y: 820, start: 20, seed: 1300, hair: "short", expression: "smile" }),
  ...person({ x: 750, y: 820, start: 36, seed: 1360, hair: "cap", expression: "smile", stubble: true, hoodie: true }),
  s(gen.line(470, 980, 430, 930, outline(1401, { strokeWidth: 6 })), 86, 88),
  s(gen.circle(426, 922, 28, fine(1402, { fill: "#2a2522", fillStyle: "solid" })), 88, 89),
  s(gen.line(610, 980, 650, 930, outline(1403, { strokeWidth: 6 })), 88, 90),
  s(gen.circle(654, 922, 28, fine(1404, { fill: "#2a2522", fillStyle: "solid" })), 90, 91),
];

const REUNION_TEXTS: Text[] = [
  { text: "Sept 5, 2025 · Puerto Rico", x: 120, y: 250, size: 74, start: 2, end: 18, rotate: -2 },
  { text: "“I was very immature", x: 140, y: 400, size: 70, start: 120, end: 140, color: ACCENT_LINE },
  { text: "and I disrespected you.”", x: 160, y: 480, size: 70, start: 140, end: 160, color: ACCENT_LINE },
  { text: "— DJ Luian", x: 600, y: 560, size: 50, start: 160, end: 168 },
  { text: "...then they performed “Diles” together.", x: 70, y: 1640, size: 54, start: 290, end: 320 },
];

export const ReunionScene: React.FC<{ totalFrames: number }> = ({ totalFrames }) => (
  <Scene strokes={REUNION_STROKES} texts={REUNION_TEXTS} totalFrames={totalFrames} />
);

// ── Scene 8: end card ────────────────────────────────────────────────────

const END_STROKES: Stroke[] = [
  // Trophy
  s(gen.path("M380 520 L700 520 C700 700 640 780 540 800 C440 780 380 700 380 520 Z", outline(1501, { stroke: ACCENT_LINE, fill: ACCENT, fillStyle: "hachure", hachureGap: 8, strokeWidth: 5 })), 4, 14),
  s(gen.path("M380 560 C300 560 300 680 400 690 M700 560 C780 560 780 680 680 690", outline(1502, { strokeWidth: 4 })), 14, 18),
  s(gen.rectangle(500, 800, 80, 90, fine(1503, { strokeWidth: 3.5 })), 18, 20),
  s(gen.rectangle(420, 890, 240, 60, shaded(1504, { hachureGap: 8 })), 20, 24),
  // Football
  s(gen.ellipse(540, 1180, 300, 170, outline(1505, { fill: "#6b4a2b", fillStyle: "hachure", hachureGap: 10, strokeWidth: 4.5 })), 40, 50),
  s(gen.line(460, 1180, 620, 1180, fine(1506, { stroke: "#f1e6cf", strokeWidth: 4 })), 50, 52),
  ...[0, 1, 2, 3].map((i) => s(gen.line(490 + i * 33, 1162, 490 + i * 33, 1198, fine(1510 + i, { stroke: "#f1e6cf", strokeWidth: 4 })), 52 + i * 0.5, 53 + i * 0.5)),
];

const END_TEXTS: Text[] = [
  { text: "Feb 2026", x: 330, y: 250, size: 90, start: 2, end: 12, rotate: -2 },
  { text: "Album of the Year", x: 260, y: 970, size: 72, start: 24, end: 38 },
  { text: "Super Bowl halftime", x: 240, y: 1290, size: 72, start: 54, end: 68 },
  { text: "Which Bad Bunny song", x: 150, y: 1470, size: 80, start: 100, end: 118, color: ACCENT_LINE },
  { text: "is your favorite? 👇", x: 190, y: 1560, size: 84, start: 118, end: 134, color: ACCENT_LINE },
];

export const EndScene: React.FC<{ totalFrames: number }> = ({ totalFrames }) => (
  <Scene strokes={END_STROKES} texts={END_TEXTS} totalFrames={totalFrames} />
);

// ── Song hit: the real music video, taped onto the page ──────────────────
// Pops in at a slight angle with tape on its corners, plays the clip (with
// its audio) and pops back out. Rendered on top of a scene.

export const SongHit: React.FC<{ src: string; label: string; durationInFrames: number }> = ({ src, label, durationInFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 12, stiffness: 160 } });
  const out = interpolate(frame, [durationInFrames - 8, durationInFrames], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const scale = pop * out;
  const tape: React.CSSProperties = {
    position: "absolute",
    width: 170,
    height: 54,
    backgroundColor: "rgba(240, 230, 200, 0.75)",
    boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
  };
  return (
    <AbsoluteFill style={{ backgroundColor: `rgba(30,20,12,${0.45 * scale})`, justifyContent: "center", alignItems: "center" }}>
      <div
        style={{
          position: "relative",
          width: 940,
          padding: 22,
          paddingBottom: 90,
          backgroundColor: "#f6efe0",
          transform: `scale(${scale}) rotate(-3deg)`,
          boxShadow: "0 24px 60px rgba(0,0,0,0.5)",
        }}
      >
        <OffthreadVideo
          src={staticFile(`${MEDIA}/${src}`)}
          // Fade the song in quickly and out slowly, so the next narration
          // line can start over its tail instead of after a hard cut.
          volume={(f) => interpolate(f, [0, 5, durationInFrames - 18, durationInFrames], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
          style={{ width: "100%", display: "block" }}
        />
        <div style={{ position: "absolute", bottom: 14, left: 0, width: "100%", textAlign: "center", fontFamily: handFont, fontWeight: 700, fontSize: 58, color: "#2a2522" }}>
          {label}
        </div>
        <div style={{ ...tape, top: -22, left: -40, transform: "rotate(-30deg)" }} />
        <div style={{ ...tape, top: -22, right: -40, transform: "rotate(28deg)" }} />
      </div>
    </AbsoluteFill>
  );
};
