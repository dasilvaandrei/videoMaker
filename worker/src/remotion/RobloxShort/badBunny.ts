// Bad Bunny Roblox Short (test #1). Media lives in public/roblox/bad-bunny/
// (gitignored):
//  - shot0-3.mp4, shot-sign.mp4: Higgsfield Seedream stills in a real
//    Roblox-screenshot look (R6 avatar, flat face decal, low-poly parts),
//    animated with Grok Video Lite using stiff R6-style motion.
//  - vo.mp3: ElevenLabs "Adam", one take, with the long pauses between
//    sentences cut down to a breath (word timings shifted to match).
//    Phonetic spellings for the voice: Vega Baha, Dee-less, D.J. Lwee-ahn.
//  - bg.m4a: "Diles" (2016), the SoundCloud song that got him signed,
//    quiet under the narration until "You just made…".
//  - song.mp4: "DtMF" (official visualizer, 1:24.3–1:29.8, the most-replayed part).

import type { RobloxShortProps } from "./RobloxShort.js";

const D = "roblox/bad-bunny";

export const badBunnyRoblox: RobloxShortProps = {
  shots: [
    { src: `${D}/shot0.mp4`, start: 0, end: 6.5, rate: 0.93 },
    { src: `${D}/shot1.mp4`, start: 6.5, end: 10.1 },
    { src: `${D}/shot-sign.mp4`, start: 10.1, end: 13.75 },
    { src: `${D}/shot2.mp4`, start: 13.75, end: 16.0, rate: 1.5 },
    { src: `${D}/shot3.mp4`, start: 16.0, end: 20.7 },
    { src: `${D}/shot3.mp4`, start: 20.7, end: 26.6, rate: 0.9, zoom: [1.12, 1.4] },
  ],
  voSrc: `${D}/vo.mp3`,
  words: [
    {w:"In",s:0.00,e:0.12}, {w:"this",s:0.16,e:0.30}, {w:"town,",s:0.36,e:0.74}, {w:"Vega",s:0.79,e:1.07}, {w:"Baja,",s:1.14,e:1.58}, {w:"Puerto",s:1.62,e:1.87}, {w:"Rico,",s:1.92,e:2.40}, {w:"there's",s:2.51,e:2.72},
    {w:"a",s:2.74,e:2.76}, {w:"kid",s:2.81,e:3.01}, {w:"named",s:3.06,e:3.37}, {w:"Benito",s:3.44,e:3.84}, {w:"bagging",s:3.95,e:4.32}, {w:"groceries",s:4.37,e:4.83}, {w:"at",s:4.88,e:4.95}, {w:"the",s:4.99,e:5.06},
    {w:"Econo",s:5.14,e:5.53}, {w:"supermarket,",s:5.60,e:6.34}, {w:"and",s:6.58,e:6.72}, {w:"on",s:6.78,e:6.87}, {w:"his",s:6.92,e:7.01}, {w:"breaks",s:7.06,e:7.35}, {w:"he's",s:7.38,e:7.51}, {w:"writing",s:7.55,e:7.81},
    {w:"songs",s:7.87,e:8.26}, {w:"and",s:8.29,e:8.41}, {w:"uploading",s:8.49,e:8.96}, {w:"them",s:9.01,e:9.16}, {w:"to",s:9.22,e:9.28}, {w:"SoundCloud.",s:9.33,e:10.11}, {w:"Then",s:10.14,e:10.31}, {w:"one",s:10.38,e:10.54},
    {w:"of",s:10.57,e:10.61}, {w:"them,",s:10.65,e:10.87}, {w:"Diles,",s:10.94,e:11.55}, {w:"gets",s:11.70,e:11.88}, {w:"him",s:11.91,e:12.00}, {w:"signed",s:12.07,e:12.42}, {w:"by",s:12.46,e:12.57}, {w:"DJ",s:12.63,e:13.01},
    {w:"Luian,",s:13.04,e:13.75}, {w:"and",s:13.76,e:13.89}, {w:"just",s:13.94,e:14.09}, {w:"four",s:14.13,e:14.34}, {w:"years",s:14.39,e:14.61}, {w:"later",s:14.67,e:14.88}, {w:"he's",s:14.92,e:15.05}, {w:"the",s:15.09,e:15.16},
    {w:"most",s:15.20,e:15.39}, {w:"streamed",s:15.42,e:15.79}, {w:"artist",s:15.85,e:16.15}, {w:"on",s:16.20,e:16.29}, {w:"Spotify,",s:16.34,e:17.01}, {w:"on",s:17.06,e:17.18}, {w:"the",s:17.21,e:17.28}, {w:"entire",s:17.34,e:17.74},
    {w:"planet.",s:17.79,e:18.26}, {w:"You",s:18.32,e:18.43}, {w:"just",s:18.48,e:18.61}, {w:"made...",s:18.66,e:19.24}, {w:"Bad",s:19.77,e:20.03}, {w:"Bunny.",s:20.09,e:20.63},
  ],
  title: "Bad Bunny",
  titleAt: 19.77,
  songSrc: `${D}/song.mp4`,
  songAt: 20.7,
  songSeconds: 5.5,
  songLabel: "DtMF",
  bgSrc: `${D}/bg.m4a`,
  bgVolume: 0.13,
  bgUntil: 18.25,
};
