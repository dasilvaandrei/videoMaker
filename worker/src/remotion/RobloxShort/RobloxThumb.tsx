// Thumbnail for a Roblox origin Short (1080x1920): life before fame on top,
// the star moment below, zoomed in so the character reads at phone size.
// The name is "???" unless the title already gives it away.
// YouTube crops Shorts thumbnails to about 4:5 in places, so everything that
// matters stays within the middle 1350 px.

import React from "react";
import { AbsoluteFill, Freeze, OffthreadVideo, staticFile } from "remotion";
import { loadFont } from "@remotion/google-fonts/LilitaOne";

const { fontFamily } = loadFont();

/** Face centre x and y, and head height, as fractions of the clip's width and height. */
export type Face = [x: number, y: number, head: number];

export type RobloxThumbProps = {
  before: string; // clip under public/
  after: string;
  beforeFace: Face;
  afterFace: Face;
  hook: string; // two or three words about the "before"
  name: string; // the artist, or "???"
};

const outline = (w: number) => {
  const s: string[] = [];
  for (let a = 0; a < 360; a += 15) {
    const r = (a * Math.PI) / 180;
    s.push(`${(Math.cos(r) * w).toFixed(1)}px ${(Math.sin(r) * w).toFixed(1)}px 0 #000`);
  }
  return [...s, `0 ${w + 8}px 0 #000`].join(", ");
};

/** Biggest size at which the longest word still fits the width. */
const fit = (text: string, max: number) => Math.min(max, 900 / (Math.max(...text.split(" ").map((w) => w.length)) * 0.56));

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Half the thumbnail, zoomed so the face sits at `faceY` and its head is about `head` px tall. */
const Half: React.FC<{ src: string; face: Face; top: number; faceY: number; head: number; zoom: [number, number]; filter: string }> = (p) => {
  const [x, y, h] = p.face;
  const z = clamp(p.head / (h * 1920), ...p.zoom);
  const [w, tall] = [1080 * z, 1920 * z];
  return (
    <div style={{ position: "absolute", top: p.top, left: 0, width: 1080, height: 960, overflow: "hidden" }}>
      <div style={{ position: "absolute", width: w, height: tall, left: clamp(540 - x * w, 1080 - w, 0), top: clamp(p.faceY - y * tall, 960 - tall, 0) }}>
        {/* the clip's first frame is the still the face was measured on */}
        <Freeze frame={0}>
          <OffthreadVideo src={staticFile(p.src)} muted style={{ width: "100%", height: "100%", objectFit: "cover", filter: p.filter }} />
        </Freeze>
      </div>
    </div>
  );
};

export const RobloxThumb: React.FC<RobloxThumbProps> = ({ before, after, beforeFace, afterFace, hook, name }) => (
  <AbsoluteFill style={{ background: "#000", fontFamily, textAlign: "center", textTransform: "uppercase", lineHeight: 0.92 }}>
    <Half src={before} face={beforeFace} top={0} faceY={450} head={270} zoom={[1.05, 1.9]} filter="saturate(0.8)" />
    <Half src={after} face={afterFace} top={960} faceY={260} head={250} zoom={[1.5, 3]} filter="saturate(1.3) brightness(1.12) contrast(1.05)" />
    <div style={{ position: "absolute", top: 950, width: 1080, height: 20, background: "#ffe14d", boxShadow: "0 0 0 8px #000" }} />
    <div style={{ position: "absolute", bottom: 1000, width: 1080, fontSize: fit(hook, 138), color: "#fff", textShadow: outline(12), transform: "rotate(-3deg)" }}>{hook}</div>
    <svg width={210} height={210} viewBox="0 0 230 230" style={{ position: "absolute", top: 865, left: 850 }}>
      <path d="M85 20 H145 V105 H200 L115 210 L30 105 H85 Z" fill="#ff3b30" stroke="#000" strokeWidth={16} strokeLinejoin="round" />
    </svg>
    <div
      style={{
        position: "absolute", bottom: 245, width: 1080, color: "#ffe14d", textShadow: outline(15), transform: "rotate(-3deg)",
        fontSize: name === "???" ? 360 : fit(name, name.includes(" ") ? 165 : 250),
      }}
    >
      {name}
    </div>
  </AbsoluteFill>
);
