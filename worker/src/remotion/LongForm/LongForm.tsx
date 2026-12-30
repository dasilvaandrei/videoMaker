// The long-form artist story (16:9): pencil drawings on notebook paper,
// drawn by a visible pencil in step with the narration, a page turn
// between scenes, and a real music-video clip taped onto the page after
// a scene's narration. Order: scene 1 (the hook) → title card → the rest
// of the scenes → outro.
//
// Props come from worker/src/jobs/publish-longform.ts, which builds them
// from worker/longform/episodes/<slug>.json.

import React, { useMemo } from "react";
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { loadFont } from "@remotion/google-fonts/PermanentMarker";
import { handFont, PageTurn } from "../ArtistHistory/sketchKit.js";
import { buildPage, fillPage, H, pencilAt, placement, toPage, W, type Built, type EpisodeElement } from "./elements.js";
import type { PersonOpts } from "./catalog.js";

export const { fontFamily: markerFont } = loadFont();

export const FPS = 30;
const LEAD = 8; // frames before the narration starts on a page
const GAP = 14; // after the narration, before the song clip pops in
const TAIL = 10;
export const TURN = 22;

export interface LongFormSong {
  src: string;
  label: string;
  seconds: number;
}

export interface LongFormScene {
  heading?: string;
  vo?: string;
  voSeconds: number;
  elements: EpisodeElement[];
  song?: LongFormSong;
}

export type LongFormProps = {
  artist: string;
  scenes: LongFormScene[];
  titleSong?: LongFormSong;
  outroSong?: LongFormSong;
  /** Render with everything already drawn (for stills). */
  finished?: boolean;
};

export interface PageLayout {
  kind: "scene" | "title" | "outro";
  scene?: number;
  from: number;
  frames: number;
  voFrames: number;
  songFrom?: number;
  songFrames?: number;
}

const TITLE_FRAMES = 6 * FPS;
// The outro doubles as the YouTube end screen (5-20 s): its middle and
// lower half stay empty for the "watch next" video and subscribe pop-ups.
export const OUTRO_SECONDS = 15;
const OUTRO_FRAMES = OUTRO_SECONDS * FPS;

export function layoutLongForm(p: LongFormProps): { pages: PageLayout[]; total: number } {
  const pages: PageLayout[] = [];
  let from = 0;
  const push = (pg: Omit<PageLayout, "from">) => {
    pages.push({ ...pg, from });
    from += pg.frames - (pg.kind === "outro" ? 0 : TURN);
  };
  const scene = (i: number) => {
    const s = p.scenes[i];
    const voFrames = Math.round(s.voSeconds * FPS);
    const songFrames = s.song ? Math.round(s.song.seconds * FPS) : 0;
    const songFrom = s.song ? LEAD + voFrames + GAP : undefined;
    const frames = LEAD + voFrames + (s.song ? GAP + songFrames : 0) + TAIL + TURN;
    push({ kind: "scene", scene: i, frames, voFrames, songFrom, songFrames: s.song ? songFrames : undefined });
  };
  if (p.scenes.length) scene(0);
  push({ kind: "title", frames: Math.max(TITLE_FRAMES, Math.round((p.titleSong?.seconds ?? 0) * FPS)) + TURN, voFrames: 0 });
  for (let i = 1; i < p.scenes.length; i++) scene(i);
  push({ kind: "outro", frames: OUTRO_FRAMES, voFrames: 0 });
  const last = pages[pages.length - 1];
  return { pages, total: last.from + last.frames };
}

// ───────────────────────────── paper ─────────────────────────────

const RULE_TOP = 150;
const RULE_GAP = 54;
const RULES = Array.from({ length: Math.floor((H - RULE_TOP) / RULE_GAP) + 1 }, (_, i) => RULE_TOP + i * RULE_GAP);
const HOLES = [200, 540, 880];

/** Landscape notebook paper. Rendered once to public/longform/paper.jpg (the LongFormPaper still). */
export const LandscapePaper: React.FC = () => (
  <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
    <defs>
      <filter id="grain">
        <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves={3} seed={7} />
        <feColorMatrix type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.42  0 0 0 0 0.35  0 0 0 0.12 0" />
      </filter>
      <radialGradient id="vignette" cx="50%" cy="50%" r="75%">
        <stop offset="65%" stopColor="#3a2c1f" stopOpacity={0} />
        <stop offset="100%" stopColor="#3a2c1f" stopOpacity={0.2} />
      </radialGradient>
      <radialGradient id="hole" cx="45%" cy="40%" r="60%">
        <stop offset="0%" stopColor="#3a2c1f" />
        <stop offset="100%" stopColor="#1e150d" />
      </radialGradient>
    </defs>
    <rect width={W} height={H} fill="#fbf8ef" />
    <rect width={W} height={H} filter="url(#grain)" />
    {RULES.map((y) => (
      <line key={y} x1="0" y1={y} x2={W} y2={y} stroke="#8fb3d9" strokeWidth={2.2} opacity={0.7} />
    ))}
    <line x1="170" y1="0" x2="170" y2={H} stroke="#e07a7a" strokeWidth={3} opacity={0.8} />
    {HOLES.map((y) => (
      <g key={y}>
        <circle cx={62} cy={y} r={24} fill="url(#hole)" />
        <circle cx={62} cy={y} r={24} fill="none" stroke="#d8d2c2" strokeWidth={2} />
      </g>
    ))}
    <rect width={W} height={H} fill="url(#vignette)" />
  </svg>
);

export const Paper: React.FC = () => <Img src={staticFile("longform/paper.jpg")} style={{ position: "absolute", inset: 0, width: W, height: H }} />;

// ───────────────────────────── drawing ─────────────────────────────

const progress = (frame: number, start: number, end: number) =>
  interpolate(frame, [start, Math.max(start + 0.01, end)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

export const Drawn: React.FC<{ built: Built[]; frame: number }> = ({ built, frame }) => (
  <>
    <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}>
      <defs>
        <filter id="pencil">
          <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves={2} seed={11} result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale={2.5} />
        </filter>
      </defs>
      <g filter="url(#pencil)" opacity={0.92}>
        {built.map((b, i) => {
          if (frame < b.start) return null;
          const { tx, ty } = placement(b, frame);
          return (
            <g key={i} transform={`translate(${tx} ${ty}) rotate(${b.rot}) scale(${b.flip ? -b.sc : b.sc} ${b.sc})`}>
              {b.pieces.map((p, n) => {
                const pr = progress(frame, p.start, p.end);
                if (pr <= 0) return null;
                if (p.fill && p.stroke === "none") return <path key={n} d={p.d} fill={p.fill} opacity={pr} />;
                return (
                  <path
                    key={n}
                    d={p.d}
                    pathLength={1}
                    strokeDasharray="1 1"
                    strokeDashoffset={1 - pr}
                    fill="none"
                    stroke={p.stroke}
                    strokeWidth={p.strokeWidth}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                );
              })}
            </g>
          );
        })}
      </g>
    </svg>
    {built.map((b, i) =>
      b.texts.map((t, n) => {
        const reveal = progress(frame, t.start, t.end) * 100;
        if (reveal <= 0) return null;
        const [x, y] = toPage(b, frame, t.x, t.y, false);
        return (
          <div
            key={`${i}-${n}`}
            style={{
              position: "absolute",
              left: x,
              top: y,
              transform: `translate(-50%, -50%) rotate(${(t.rotate ?? 0) + b.rot}deg)`,
              fontFamily: handFont,
              fontWeight: 700,
              fontSize: t.size * b.sc,
              lineHeight: 1,
              color: t.color ?? "#2a2522",
              whiteSpace: "nowrap",
              padding: "0.15em 0.25em",
              clipPath: `inset(-30% ${100 - reveal}% -30% -4%)`,
            }}
          >
            {t.text}
          </div>
        );
      })
    )}
  </>
);

// A yellow pencil, tip at (0, 0), held at an angle from the lower right.
const Pencil: React.FC<{ x: number; y: number; lift: number; frame: number; drawing: boolean }> = ({ x, y, lift, frame, drawing }) => {
  const wobble = drawing ? Math.sin(frame * 1.7) * 1.5 : Math.sin(frame / 10) * 0.8;
  const up = lift * 16;
  return (
    <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
      {/* shadow on the paper, further away when lifted */}
      <g transform={`translate(${x + 14 + lift * 26} ${y + 8 + lift * 18}) rotate(${-58 + wobble})`} opacity={0.16 - lift * 0.05}>
        <path d="M0 0 L50 -12 L340 -12 L340 12 L50 12 Z" fill="#2a1d10" />
      </g>
      <g transform={`translate(${x} ${y - up}) rotate(${-58 + wobble}) scale(0.92)`}>
        <path d="M0 0 L16 -5 L16 5 Z" fill="#3a3a3a" />
        <path d="M16 -5 L54 -15 L54 15 L16 5 Z" fill="#ecc896" stroke="#b08a5a" strokeWidth={1.5} />
        <rect x={54} y={-15} width={250} height={10} fill="#f7cd3c" />
        <rect x={54} y={-5} width={250} height={10} fill="#f2b705" />
        <rect x={54} y={5} width={250} height={10} fill="#d99a00" />
        <rect x={304} y={-15} width={34} height={30} fill="#c9c9c9" stroke="#999" strokeWidth={1.5} />
        <path d="M312 -15 L312 15 M322 -15 L322 15 M330 -15 L330 15" stroke="#9a9a9a" strokeWidth={2} />
        <path d="M338 -15 L356 -15 Q366 -15 366 -5 L366 5 Q366 15 356 15 L338 15 Z" fill="#f08aa0" stroke="#c96078" strokeWidth={1.5} />
      </g>
    </svg>
  );
};

/** A page of drawing that draws itself, with the pencil doing it. */
const DrawnPage: React.FC<{ elements: EpisodeElement[]; seed: number; drawFrom: number; drawUntil: number; frames: number; finished?: boolean; children?: React.ReactNode }> = ({
  elements,
  seed,
  drawFrom,
  drawUntil,
  frames,
  finished,
  children,
}) => {
  const frame = useCurrentFrame();
  const { built, actions } = useMemo(() => buildPage(elements, seed, drawFrom, drawUntil, FPS), [elements, seed, drawFrom, drawUntil]);
  const f = finished ? 1e6 : frame;
  const pen = pencilAt(built, actions, f);
  const camera = interpolate(frame, [0, Math.max(1, frames)], [1, 1.035]);
  return (
    <AbsoluteFill style={{ backgroundColor: "#fbf8ef" }}>
      <Paper />
      <AbsoluteFill style={{ transform: `scale(${camera})`, transformOrigin: "50% 55%" }}>
        <Drawn built={built} frame={f} />
        {!finished && <Pencil {...pen} frame={frame} />}
      </AbsoluteFill>
      {children}
    </AbsoluteFill>
  );
};

// ───────────────────────────── song clip ─────────────────────────────

const SongHit: React.FC<{ song: LongFormSong; frames: number }> = ({ song, frames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 13, stiffness: 150 } });
  const out = interpolate(frame, [frames - 9, frames], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const scale = pop * out;
  const tape: React.CSSProperties = { position: "absolute", width: 190, height: 56, backgroundColor: "rgba(240, 230, 200, 0.78)", boxShadow: "0 2px 6px rgba(0,0,0,0.25)" };
  return (
    <AbsoluteFill style={{ backgroundColor: `rgba(30,20,12,${0.4 * scale})`, justifyContent: "center", alignItems: "center" }}>
      <div style={{ position: "relative", width: 1160, padding: 22, paddingBottom: 96, backgroundColor: "#f6efe0", transform: `scale(${scale}) rotate(-2deg)`, boxShadow: "0 24px 60px rgba(0,0,0,0.5)" }}>
        <OffthreadVideo
          src={staticFile(song.src)}
          style={{ width: 1116, height: 628, objectFit: "cover", display: "block" }}
          volume={(f) => interpolate(f, [0, 8, frames - 12, frames], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
        />
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 18, textAlign: "center", fontFamily: handFont, fontWeight: 700, fontSize: 58, color: "#2a2522" }}>
          ♪ {song.label}
        </div>
        <div style={{ ...tape, left: -50, top: -18, transform: "rotate(-32deg)" }} />
        <div style={{ ...tape, right: -50, top: -18, transform: "rotate(30deg)" }} />
      </div>
    </AbsoluteFill>
  );
};

const SongAudio: React.FC<{ song: LongFormSong; frames: number }> = ({ song, frames }) => (
  <Audio
    src={staticFile(song.src)}
    volume={(f) => interpolate(f, [0, 10, frames - 20, frames], [0, 0.9, 0.9, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
  />
);

// ───────────────────────────── pages ─────────────────────────────

const titleElements = (artist: string): EpisodeElement[] => [
  { type: "text", text: "The Story of", x: 0.5, y: 0.3, size: 96 },
  { type: "text", text: artist, x: 0.5, y: 0.5, size: artist.length > 12 ? 170 : 210, color: "#d94434" },
  { type: "star", x: 0.2, y: 0.62, scale: 0.55, color: "yellow" },
  { type: "note", x: 0.8, y: 0.64, scale: 0.6 },
  { type: "arrow", from: [0.34, 0.68], to: [0.66, 0.68], curve: 0.08 },
];

// End screen layout. In YouTube Studio the "video" element goes in the
// empty box under "Watch this next" (left, x 0.12-0.58, y 0.47-0.92) and the
// "subscribe" element in the space under "Subscribe!" (right, around x 0.78,
// y 0.66). Nothing is drawn there.
const outroElements = (artist: string): EpisodeElement[] => [
  { type: "text", text: "Thanks for watching!", x: 0.5, y: 0.13, size: 100 },
  { type: "text", text: `Which ${artist} song is your favorite?`, x: 0.5, y: 0.25, size: 58 },
  { type: "text", text: "Watch this next", x: 0.35, y: 0.37, size: 64, color: "#d94434" },
  { type: "arrow", from: [0.35, 0.405], to: [0.35, 0.46], curve: 0 },
  { type: "text", text: "Subscribe!", x: 0.78, y: 0.37, size: 64, color: "#d94434" },
  { type: "arrow", from: [0.78, 0.405], to: [0.78, 0.46], curve: 0 },
  { type: "note", x: 0.95, y: 0.2, scale: 0.45 },
  { type: "heart", x: 0.07 + 0.06, y: 0.2, scale: 0.4 },
];

const ScenePage: React.FC<{ scene: LongFormScene; layout: PageLayout; index: number; finished?: boolean }> = ({ scene, layout, index, finished }) => {
  // Never a blank page: the drawing starts while the previous page is still
  // turning away (frame 0, LEAD frames before the narration), and the first
  // picture starts right away even if its cue comes later in the narration.
  // fillPage blows small scenes up to use the whole page.
  const elements = useMemo(() => {
    const early = -LEAD / FPS;
    const pics = fillPage(scene.elements, (index + 1) * 7919).map((e, i) => (i === 0 ? { ...e, atSec: Math.min(e.atSec ?? 0, scene.heading ? 0.4 : early) } : e));
    return scene.heading ? [{ type: "text", text: scene.heading, x: 0.5, y: 0.085, size: 70, atSec: early } as EpisodeElement, ...pics] : pics;
  }, [scene, index]);
  const drawUntil = LEAD + layout.voFrames + (scene.song ? GAP - 4 : 0);
  return (
    <DrawnPage elements={elements} seed={(index + 1) * 7919} drawFrom={LEAD} drawUntil={drawUntil} frames={layout.frames} finished={finished}>
      {scene.vo && (
        <Sequence from={LEAD} durationInFrames={layout.voFrames + 2}>
          <Audio src={staticFile(scene.vo)} />
        </Sequence>
      )}
      {scene.song && layout.songFrom != null && (
        <Sequence from={layout.songFrom} durationInFrames={layout.songFrames}>
          <SongHit song={scene.song} frames={layout.songFrames!} />
        </Sequence>
      )}
    </DrawnPage>
  );
};

const TurningPage: React.FC<{ frames: number; children: React.ReactNode }> = ({ frames, children }) => {
  const frame = useCurrentFrame();
  return (
    <PageTurn frame={frame} durationInFrames={frames} turnFrames={TURN}>
      {children}
    </PageTurn>
  );
};

export const LongForm: React.FC<LongFormProps> = (props) => {
  const { pages } = useMemo(() => layoutLongForm(props), [props]);
  const title = useMemo(() => titleElements(props.artist), [props.artist]);
  const outro = useMemo(() => outroElements(props.artist), [props.artist]);
  // Earlier pages sit on top so they can turn away and uncover the next one.
  return (
    <AbsoluteFill style={{ backgroundColor: "#ece6d6" }}>
      {pages
        .map((pg, i) => ({ pg, i }))
        .reverse()
        .map(({ pg, i }) => {
          const isLast = i === pages.length - 1;
          let body: React.ReactNode;
          if (pg.kind === "scene") {
            body = <ScenePage scene={props.scenes[pg.scene!]} layout={pg} index={pg.scene!} finished={props.finished} />;
          } else {
            const song = pg.kind === "title" ? props.titleSong : props.outroSong;
            body = (
              <DrawnPage
                elements={pg.kind === "title" ? title : outro}
                seed={pg.kind === "title" ? 31 : 37}
                drawFrom={0}
                drawUntil={pg.kind === "title" ? pg.frames - TURN - 30 : 4 * FPS}
                frames={pg.frames}
                finished={props.finished}
              >
                {song && <SongAudio song={song} frames={pg.frames - (pg.kind === "title" ? TURN / 2 : 0)} />}
              </DrawnPage>
            );
          }
          return (
            <Sequence key={i} from={pg.from} durationInFrames={pg.frames}>
              {isLast ? body : <TurningPage frames={pg.frames}>{body}</TurningPage>}
            </Sequence>
          );
        })}
    </AbsoluteFill>
  );
};

// ───────────────────────────── stills ─────────────────────────────

export const LongFormPaper: React.FC = () => (
  <AbsoluteFill>
    <LandscapePaper />
  </AbsoluteFill>
);

export type LongFormThumbnailProps = {
  artist: string;
  /** Big words next to the drawing, e.g. "FROM BAGGING GROCERIES…" */
  hook: string;
  person: PersonOpts;
  /** Extra drawings beside the person (catalog elements). */
  elements?: EpisodeElement[];
};

export const LongFormThumbnail: React.FC<LongFormThumbnailProps> = ({ artist, hook, person, elements = [] }) => {
  const all = useMemo<EpisodeElement[]>(() => [{ ...person, type: "person", x: 0.76, y: 1.02, scale: 1.75 }, ...elements], [person, elements]);
  const { built } = useMemo(() => buildPage(all, 4242, 0, 100, FPS), [all]);
  const outlineText = (stroke: string, width: number): React.CSSProperties => ({ WebkitTextStroke: `${width}px ${stroke}`, paintOrder: "stroke fill" });
  return (
    <AbsoluteFill style={{ backgroundColor: "#fbf8ef", overflow: "hidden" }}>
      <AbsoluteFill style={{ width: W, height: H, transform: `scale(${1280 / W})`, transformOrigin: "0 0" }}>
        <Paper />
        <Drawn built={built} frame={1e6} />
        <div style={{ position: "absolute", left: 200, top: 130, width: 1060, fontFamily: markerFont, lineHeight: 1.04 }}>
          <div style={{ fontSize: artist.length > 12 ? 150 : 190, color: "#d94434", transform: "rotate(-3deg)", ...outlineText("#2a2522", 14) }}>{artist.toUpperCase()}</div>
          <div style={{ marginTop: 40, fontSize: 100, color: "#2a2522", transform: "rotate(-2deg)", ...outlineText("#fbf8ef", 12) }}>{hook}</div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Every catalog drawing laid out on one page, for checking the art. */
export const LongFormCatalogSheet: React.FC<{ names: string[]; person?: PersonOpts }> = ({ names, person }) => {
  const els = useMemo<EpisodeElement[]>(
    () =>
      names.map((n, i) => ({
        ...(n === "person" ? person : {}),
        type: n,
        x: 0.14 + (i % 8) * 0.112,
        y: 0.26 + Math.floor(i / 8) * 0.25,
        scale: n === "person" ? 0.42 : 0.36,
        label: n,
        text: ["store", "billboard", "sign", "calendar", "newspaper"].includes(n) ? "TEXT" : undefined,
      })),
    [names, person]
  );
  return <DrawnPage elements={els} seed={99} drawFrom={0} drawUntil={10} frames={1} finished />;
};
