// Roblox-style artist origin Short (≤30 s, 9:16). The clips are made with
// Higgsfield (a still per beat, animated into a short clip), the narration
// is one ElevenLabs take, and this composition cuts them together with
// game-style word captions, the artist's name reveal, and their biggest song.
//
// Everything is data-driven (RobloxShortProps) so each artist is just a new
// props file plus its media in public/roblox/<artist>/.

import React from "react";
import {
  AbsoluteFill,
  Audio,
  interpolate,
  OffthreadVideo,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { loadFont } from "@remotion/google-fonts/LilitaOne";

const { fontFamily } = loadFont();

export const ROBLOX_FPS = 30;

export type RobloxShot = {
  src: string; // under public/
  start: number; // seconds on the timeline
  end: number;
  rate?: number; // playback speed of the source clip
  zoom?: [number, number]; // slow push-in from → to
  brightness?: number; // lift a clip that came out too dark (1 = unchanged)
};

export type RobloxWord = { w: string; s: number; e: number };

export type RobloxShortProps = {
  shots: RobloxShot[];
  voSrc: string;
  words: RobloxWord[];
  title: string; // the artist's name, revealed big at titleAt
  titleAt: number;
  songSrc: string; // video file whose audio is the song clip
  songAt: number;
  songSeconds: number;
  songLabel: string;
  /** The song that broke the artist, quiet under the narration until bgUntil. */
  bgSrc?: string;
  bgVolume?: number;
  bgUntil?: number;
  /** Big "GUESS WHO?" over the first two seconds. */
  guessWho?: boolean;
};

/** Total frames: the song ends the video, plus a short tail. */
export function robloxShortFrames(p: RobloxShortProps): number {
  return Math.ceil((p.songAt + p.songSeconds) * ROBLOX_FPS) + 6;
}

const s2f = (s: number) => Math.round(s * ROBLOX_FPS);

const Shot: React.FC<{ shot: RobloxShot }> = ({ shot }) => {
  const frame = useCurrentFrame();
  const len = s2f(shot.end - shot.start);
  const [z0, z1] = shot.zoom ?? [1.0, 1.06];
  const scale = interpolate(frame, [0, len], [z0, z1], { extrapolateRight: "clamp" });
  // quick punch-in on the cut so each shot lands
  const punch = interpolate(frame, [0, 5], [1.06, 1], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ transform: `scale(${scale * punch})` }}>
      <OffthreadVideo
        src={staticFile(shot.src)}
        muted
        playbackRate={shot.rate ?? 1}
        style={{ width: "100%", height: "100%", objectFit: "cover", filter: shot.brightness ? `brightness(${shot.brightness})` : undefined }}
      />
    </AbsoluteFill>
  );
};

/** Words grouped into short caption chunks, split at punctuation or 3 words. */
function chunk(words: RobloxWord[]): RobloxWord[][] {
  const out: RobloxWord[][] = [];
  let cur: RobloxWord[] = [];
  for (const w of words) {
    cur.push(w);
    if (cur.length === 3 || /[.,!?…]$/.test(w.w)) {
      out.push(cur);
      cur = [];
    }
  }
  if (cur.length) out.push(cur);
  return out;
}

const STROKE = "0 0 0 #000, 6px 6px 0 #000, -3px -3px 0 #000, 3px -3px 0 #000, -3px 3px 0 #000, 0 8px 18px rgba(0,0,0,.45)";

const Captions: React.FC<{ words: RobloxWord[]; stopAt: number }> = ({ words, stopAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const groups = chunk(words.filter((w) => w.s < stopAt));
  const idx = groups.findIndex((g, i) => t >= g[0].s && t < (groups[i + 1]?.[0].s ?? g[g.length - 1].e + 0.3));
  if (idx === -1) return null;
  const g = groups[idx];
  const pop = spring({ frame: frame - s2f(g[0].s), fps, config: { damping: 12, stiffness: 220 } });
  return (
    <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: 1180 }}>
      <div
        style={{
          fontFamily,
          fontSize: 108,
          lineHeight: 1.1,
          textAlign: "center",
          width: "100%",
          boxSizing: "border-box",
          padding: "0 80px",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          columnGap: 26,
          transform: `scale(${0.7 + 0.3 * pop}) rotate(${(idx % 2 ? 1 : -1) * 2}deg)`,
          textTransform: "uppercase",
        }}
      >
        {g.map((w, i) => (
          <span key={i} style={{ color: t >= w.s ? "#ffe14d" : "#ffffff", textShadow: STROKE }}>
            {w.w.replace(/\.\.\.$/, "…")}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};

const TitleReveal: React.FC<{ title: string; songLabel: string }> = ({ title, songLabel }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 9, stiffness: 160 } });
  const label = spring({ frame: frame - 18, fps, config: { damping: 14 } });
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "flex-start", paddingTop: 300 }}>
      <div style={{ fontFamily, fontSize: 210, color: "#ffe14d", textShadow: STROKE, transform: `scale(${pop}) rotate(-4deg)`, textAlign: "center", lineHeight: 0.95 }}>
        {title.toUpperCase()}
      </div>
      <div
        style={{
          marginTop: 1050,
          fontFamily,
          fontSize: 64,
          color: "#fff",
          background: "rgba(0,0,0,.6)",
          borderRadius: 999,
          padding: "16px 44px",
          opacity: label,
          transform: `translateY(${(1 - label) * 40}px)`,
        }}
      >
        🎵 {songLabel}
      </div>
    </AbsoluteFill>
  );
};

const GUESS_SECONDS = 2;

const GuessWho: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // Readable from the very first frame: that's when people decide to swipe.
  const pop = spring({ frame, fps, from: 0.85, to: 1, config: { damping: 7, stiffness: 180 } });
  const out = interpolate(frame, [s2f(GUESS_SECONDS) - 6, s2f(GUESS_SECONDS)], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 230 }}>
      <div style={{ fontFamily, fontSize: 230, lineHeight: 0.92, color: "#fff", textShadow: STROKE, textAlign: "center", opacity: out, transform: `scale(${pop * (0.8 + 0.2 * out)}) rotate(-4deg)` }}>
        GUESS
        <br />
        <span style={{ color: "#ffe14d" }}>WHO?</span>
      </div>
    </AbsoluteFill>
  );
};

export const RobloxShort: React.FC<RobloxShortProps> = (p) => {
  const total = robloxShortFrames(p);
  const songLen = s2f(p.songSeconds);
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {p.shots.map((shot, i) => (
        <Sequence key={i} from={s2f(shot.start)} durationInFrames={s2f(shot.end - shot.start)}>
          <Shot shot={shot} />
        </Sequence>
      ))}
      <Audio src={staticFile(p.voSrc)} />
      {p.bgSrc && p.bgUntil ? (
        <Sequence durationInFrames={s2f(p.bgUntil)}>
          <Audio
            src={staticFile(p.bgSrc)}
            volume={(f) =>
              interpolate(f, [0, 8, s2f(p.bgUntil!) - 12, s2f(p.bgUntil!)], [0, p.bgVolume ?? 0.14, p.bgVolume ?? 0.14, 0], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              })
            }
          />
        </Sequence>
      ) : null}
      {p.guessWho ? (
        <Sequence durationInFrames={s2f(GUESS_SECONDS)}>
          <GuessWho />
        </Sequence>
      ) : null}
      <Captions words={p.words} stopAt={p.titleAt} />
      <Sequence from={s2f(p.titleAt)}>
        <TitleReveal title={p.title} songLabel={p.songLabel} />
      </Sequence>
      <Sequence from={s2f(p.songAt)} durationInFrames={total - s2f(p.songAt)}>
        <Audio
          src={staticFile(p.songSrc)}
          volume={(f) => interpolate(f, [0, 4, songLen - 15, songLen], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
        />
      </Sequence>
    </AbsoluteFill>
  );
};
