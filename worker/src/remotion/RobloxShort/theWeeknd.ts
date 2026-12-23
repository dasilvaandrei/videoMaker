// The Weeknd Roblox Short. Media lives in public/roblox/the-weeknd/ (gitignored):
//  - shot0-4.mp4: Higgsfield Seedream stills (Roblox-screenshot look),
//    animated with Grok Video Lite.
//  - vo.mp3: Higgsfield Seed Audio 1.5, voice "Cody" (voice rotation #2),
//    one continuous take. No timestamps, so word timings were spread over
//    the speech blocks found with silencedetect.
//  - bg.m4a: "Wicked Games" (2011), instrumental intro, quiet under the
//    narration until "You just made…".
//  - song.m4a: "Blinding Lights" (official audio, 0:57.3–1:02.8, the most-replayed part).

import type { RobloxShortProps } from "./RobloxShort.js";

const D = "roblox/the-weeknd";

export const theWeekndRoblox: RobloxShortProps = {
  shots: [
    { src: `${D}/shot0.mp4`, start: 0, end: 5.65 },
    { src: `${D}/shot1.mp4`, start: 5.65, end: 10.2, brightness: 1.6 },
    { src: `${D}/shot2.mp4`, start: 10.2, end: 13.15 },
    { src: `${D}/shot3.mp4`, start: 13.15, end: 17.9 },
    { src: `${D}/shot4.mp4`, start: 17.9, end: 26.1, rate: 0.74, zoom: [1.0, 1.3] },
  ],
  voSrc: `${D}/vo.mp3`,
  words: [
    {w:"In",s:0.00,e:0.16}, {w:"this",s:0.18,e:0.45}, {w:"town,",s:0.47,e:0.73}, {w:"Toronto,",s:0.88,e:1.31}, {w:"there's",s:1.33,e:1.72}, {w:"a",s:1.74,e:1.85}, {w:"high",s:1.87,e:2.14}, {w:"school",s:2.16,e:2.55},
    {w:"dropout",s:2.57,e:3.00}, {w:"named",s:3.02,e:3.35}, {w:"Abel",s:3.37,e:3.64}, {w:"folding",s:3.66,e:4.10}, {w:"shirts",s:4.12,e:4.50}, {w:"at",s:4.52,e:4.69}, {w:"American",s:4.71,e:5.19}, {w:"Apparel,",s:5.21,e:5.65},
    {w:"and",s:5.67,e:5.89}, {w:"at",s:5.91,e:6.08}, {w:"night",s:6.10,e:6.42}, {w:"he's",s:6.44,e:6.67}, {w:"secretly",s:6.69,e:7.17}, {w:"uploading",s:7.19,e:7.74}, {w:"songs",s:7.76,e:8.08}, {w:"to",s:8.10,e:8.27},
    {w:"YouTube",s:8.29,e:8.72}, {w:"with",s:8.74,e:9.02}, {w:"no",s:9.04,e:9.21}, {w:"name",s:9.23,e:9.50}, {w:"and",s:9.52,e:9.74}, {w:"no",s:9.76,e:9.93}, {w:"face.",s:9.95,e:10.22}, {w:"Then",s:10.24,e:10.52},
    {w:"Drake",s:10.54,e:10.87}, {w:"hears",s:10.89,e:11.21}, {w:"them",s:11.23,e:11.51}, {w:"and",s:11.53,e:11.75}, {w:"shares",s:11.77,e:12.15}, {w:"them",s:12.17,e:12.44}, {w:"on",s:12.46,e:12.63}, {w:"his",s:12.65,e:12.87},
    {w:"blog,",s:12.89,e:13.17}, {w:"and",s:13.19,e:13.41}, {w:"years",s:13.43,e:13.75}, {w:"later,",s:13.77,e:14.10}, {w:"Blinding",s:14.12,e:14.61}, {w:"Lights",s:14.63,e:15.01}, {w:"becomes",s:15.03,e:15.47}, {w:"the",s:15.49,e:15.71},
    {w:"most",s:15.73,e:16.00}, {w:"streamed",s:16.02,e:16.51}, {w:"song",s:16.53,e:16.80}, {w:"in",s:16.82,e:16.99}, {w:"Spotify",s:17.01,e:17.45}, {w:"history.",s:17.47,e:17.90}, {w:"You",s:17.92,e:18.14}, {w:"just",s:18.16,e:18.44},
    {w:"made...",s:18.46,e:18.73}, {w:"The",s:19.43,e:19.62}, {w:"Weeknd.",s:19.64,e:20.10},
  ],
  title: "The Weeknd",
  titleAt: 19.43,
  songSrc: `${D}/song.m4a`,
  songAt: 20.15,
  songSeconds: 5.5,
  songLabel: "Blinding Lights",
  bgSrc: `${D}/bg.m4a`,
  bgVolume: 0.13,
  bgUntil: 17.8,
};
