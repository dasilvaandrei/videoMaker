// Bad Bunny Roblox Short (test #1). Media lives in public/roblox/bad-bunny/
// (gitignored): shot0-3.mp4 from Higgsfield (Seedream stills animated with
// Grok Video Lite), vo.mp3 from ElevenLabs, song.mp4 = "DtMF" (official visualizer, 1:24.3–1:29.8, the most-replayed part).
// Word timings come from the ElevenLabs take; "Baha" is the phonetic
// spelling the voice needed, shown on screen as "Baja".

import type { RobloxShortProps } from "./RobloxShort.js";

const D = "roblox/bad-bunny";

export const badBunnyRoblox: RobloxShortProps = {
  shots: [
    { src: `${D}/shot0.mp4`, start: 0, end: 6.2, rate: 0.97 },
    { src: `${D}/shot1.mp4`, start: 6.2, end: 10.7 },
    { src: `${D}/shot2.mp4`, start: 10.7, end: 14.6, rate: 1.5 },
    { src: `${D}/shot3.mp4`, start: 14.6, end: 20.65 },
    { src: `${D}/shot3.mp4`, start: 20.65, end: 26.4, rate: 0.9, zoom: [1.12, 1.35] },
  ],
  voSrc: `${D}/vo.mp3`,
  words: [
    {w:"In",s:0.00,e:0.13}, {w:"this",s:0.16,e:0.29}, {w:"town,",s:0.34,e:0.82}, {w:"there's",s:1.03,e:1.24}, {w:"a",s:1.28,e:1.30}, {w:"kid",s:1.33,e:1.59}, {w:"bagging",s:1.74,e:2.06}, {w:"groceries",s:2.10,e:2.59}, {w:"at",s:2.87,e:3.01}, {w:"a",s:3.04,e:3.08}, {w:"supermarket",s:3.11,e:3.70}, {w:"in",s:3.85,e:4.00}, {w:"Vega",s:4.08,e:4.32}, {w:"Baja,",s:4.35,e:4.88}, {w:"Puerto",s:4.98,e:5.22}, {w:"Rico.",s:5.28,e:5.84},
    {w:"On",s:6.28,e:6.42}, {w:"his",s:6.47,e:6.57}, {w:"breaks,",s:6.62,e:7.16}, {w:"he",s:7.37,e:7.45}, {w:"makes",s:7.51,e:7.69}, {w:"songs",s:7.72,e:8.01}, {w:"on",s:8.05,e:8.12}, {w:"his",s:8.16,e:8.26}, {w:"phone",s:8.29,e:8.72}, {w:"and",s:8.84,e:9.02}, {w:"posts",s:9.08,e:9.36}, {w:"them",s:9.38,e:9.50}, {w:"online.",s:9.54,e:10.18},
    {w:"One",s:10.79,e:10.98}, {w:"night,",s:11.02,e:11.47}, {w:"a",s:11.60,e:11.66}, {w:"song",s:11.76,e:12.02}, {w:"blows",s:12.09,e:12.34}, {w:"up.",s:12.41,e:12.76}, {w:"Millions",s:13.14,e:13.54}, {w:"of",s:13.57,e:13.63}, {w:"plays.",s:13.69,e:14.33},
    {w:"Seven",s:14.71,e:14.96}, {w:"years",s:15.01,e:15.19}, {w:"later,",s:15.24,e:15.69}, {w:"he's",s:15.96,e:16.16}, {w:"the",s:16.20,e:16.27}, {w:"most",s:16.32,e:16.51}, {w:"streamed",s:16.56,e:16.94}, {w:"artist",s:17.00,e:17.33}, {w:"on",s:17.39,e:17.50}, {w:"the",s:17.53,e:17.60}, {w:"planet.",s:17.64,e:18.14},
    {w:"You",s:18.47,e:18.60}, {w:"just",s:18.67,e:18.83}, {w:"made...",s:18.88,e:19.35}, {w:"Bad",s:19.74,e:19.99}, {w:"Bunny.",s:20.05,e:20.62},
  ],
  title: "Bad Bunny",
  titleAt: 19.74,
  songSrc: `${D}/song.mp4`,
  songAt: 20.65,
  songSeconds: 5.5,
  songLabel: "DtMF",
};
