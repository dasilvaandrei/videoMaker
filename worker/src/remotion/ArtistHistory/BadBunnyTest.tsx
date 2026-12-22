// The full Bad Bunny artist-history video: nine hand-drawn scenes joined by
// page turns, an ElevenLabs narration line per scene, and "song hits" —
// a few seconds of the real music video taped onto the page — after the
// narration in four of them. Media lives in public/artist-history/bad-bunny
// (generated locally, not committed).
//
// Each scene's last TURN_FRAMES overlap the next scene's start: the
// outgoing page turns away on top while the next one is already drawing
// underneath, and the next narration line starts once the turn is done.

import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { PageTurn } from "./sketchKit.js";
import { GroceryBagScene } from "./GroceryBagScene.js";
import { LabelSigningScene } from "./LabelSigningScene.js";
import { HotHundredScene } from "./HotHundredScene.js";
import { ChristmasScene, EndScene, HookScene, ReunionScene, SongHit, SplitScene, TakeoverScene } from "./BadBunnyScenes.js";

const FPS = 30;
const TURN_FRAMES = 20;
const HIT_FRAMES = 120; // 4s of each music video
const MEDIA = "artist-history/bad-bunny";

interface SceneSpec {
  Component: React.FC<{ totalFrames: number }>;
  voSeconds: number; // measured length of vo-<i>.mp3
  minFrames: number; // how long the drawing itself needs
  hit?: { src: string; label: string };
}

// voSeconds: length of each vo-<i>.mp3 piece of the single narration take.
const SCENES: SceneSpec[] = [
  { Component: HookScene, voSeconds: 7.33, minFrames: 160 },
  { Component: GroceryBagScene, voSeconds: 10.44, minFrames: 185, hit: { src: "diles.mp4", label: "“Diles” · 2016" } },
  { Component: LabelSigningScene, voSeconds: 6.62, minFrames: 185 },
  { Component: HotHundredScene, voSeconds: 7.05, minFrames: 180, hit: { src: "ilikeit.mp4", label: "“I Like It” · 2018" } },
  { Component: SplitScene, voSeconds: 7.72, minFrames: 175 },
  { Component: ChristmasScene, voSeconds: 5.86, minFrames: 130 },
  { Component: TakeoverScene, voSeconds: 8.23, minFrames: 120, hit: { src: "titi.mp4", label: "“Tití Me Preguntó” · 2022" } },
  { Component: ReunionScene, voSeconds: 14.29, minFrames: 330, hit: { src: "diles-reunion.mp4", label: "“Diles” · together again" } },
  { Component: EndScene, voSeconds: 6.95, minFrames: 150 },
];

// The narration is one continuous take cut at the pauses between lines, so
// each piece already carries its natural breath. A scene's narration starts
// as the previous page turns over, and the next line starts the moment this
// one ends — or, after a song hit, over the song's fade-out.
const HIT_OVERLAP = 14;
const timeline = SCENES.map((sc, i) => {
  const voStart = 0;
  const voEnd = Math.ceil(sc.voSeconds * FPS);
  const hitStart = voEnd;
  const contentEnd = sc.hit ? hitStart + HIT_FRAMES - HIT_OVERLAP : voEnd;
  const frames = Math.max(sc.minFrames, contentEnd) + (i === SCENES.length - 1 ? 30 : TURN_FRAMES);
  return { ...sc, voStart, hitStart, frames };
});

export const BAD_BUNNY_TEST_FRAMES = timeline.reduce((sum, sc) => sum + sc.frames, 0) - TURN_FRAMES * (SCENES.length - 1);

const Turning: React.FC<{ frames: number; isLast: boolean; children: React.ReactNode }> = ({ frames, isLast, children }) => {
  const frame = useCurrentFrame();
  if (isLast) return <>{children}</>;
  return (
    <PageTurn frame={frame} durationInFrames={frames} turnFrames={TURN_FRAMES}>
      {children}
    </PageTurn>
  );
};

export const BadBunnyTest: React.FC = () => {
  let from = 0;
  const sequences = timeline.map((sc, i) => {
    const start = from;
    from += sc.frames - TURN_FRAMES;
    const { Component } = sc;
    return (
      // Earlier scenes sit on top, so the turning page covers the next one.
      <Sequence key={i} from={start} durationInFrames={sc.frames} style={{ zIndex: SCENES.length - i }}>
        <Turning frames={sc.frames} isLast={i === SCENES.length - 1}>
          <AbsoluteFill>
            <Component totalFrames={sc.frames} />
            {sc.hit && (
              <Sequence from={sc.hitStart} durationInFrames={HIT_FRAMES}>
                <SongHit src={sc.hit.src} label={sc.hit.label} durationInFrames={HIT_FRAMES} />
              </Sequence>
            )}
          </AbsoluteFill>
        </Turning>
        <Sequence from={sc.voStart}>
          <Audio src={staticFile(`${MEDIA}/vo-${i}.mp3`)} />
        </Sequence>
      </Sequence>
    );
  });
  return <AbsoluteFill style={{ backgroundColor: "#3a2c1f" }}>{sequences}</AbsoluteFill>;
};
