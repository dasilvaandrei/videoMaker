// GTA 6 gameplay shown on the bottom half of every ranking video, for the
// whole video. Shared by resolve-bg-loops.ts (which cuts, compresses and
// uploads these), render-ranking-videos.ts (which picks one at random per
// video) and cleanup-published-storage.ts (which deletes any bg-loops/
// file no longer listed here), so the three can't drift apart.
//
// Every source is real GTA 6 footage (the game came out 2026-11-19),
// licensed Creative Commons Attribution on YouTube, from a channel that
// labels its uploads free to use. Each window was checked by eye to be
// actual driving, not menus or cutscenes.
//
// Each window is long enough to cover a whole video; RankingCountdown
// still loops it if a video ever runs longer.

export const GAMEPLAY_LOOP_SECONDS = 75;

// render-ranking-videos.ts falls back to the first entry if the randomly
// picked one is missing from Storage.
export const GAMEPLAY_LOOPS: { path: string; videoId: string; startSeconds: number }[] = [
  // "GTA 6 Gameplay No Copyright (4K) 1 HOUR" — Orbital - No Copyright Gameplay
  { path: "bg-loops/gta6-orbital-causeway.mp4", videoId: "EJJS0YV_f-s", startSeconds: 600 },
  { path: "bg-loops/gta6-orbital-bridge.mp4", videoId: "EJJS0YV_f-s", startSeconds: 2000 },
  // "GTA 6 Gameplay No Copyright (4K)" — Orbital - No Copyright Gameplay
  { path: "bg-loops/gta6-orbital-downtown.mp4", videoId: "kWcv0ZidlWc", startSeconds: 300 },
  // "GTA 6 Gameplay No Copyright (4K)" — OrbitalNCG +
  { path: "bg-loops/gta6-orbital-sunset.mp4", videoId: "664W6oJV7I0", startSeconds: 200 },
  // "GTA 6 Cinematic Driving Gameplay #2" — Dope Gameplays
  { path: "bg-loops/gta6-cinematic-drive-2.mp4", videoId: "35q4qloamW0", startSeconds: 150 },
  // "GTA 6 Cinematic Driving Gameplay" — Dope Gameplays
  { path: "bg-loops/gta6-cinematic-drive.mp4", videoId: "UKv2v3RxDIA", startSeconds: 150 },
  // "Gta 6 Relaxing Sunny Drive #2" — Ftug - No Copyright Gameplay
  { path: "bg-loops/gta6-sunny-drive.mp4", videoId: "mR9xcPEVdj4", startSeconds: 150 },
];
// Check a window by eye before adding it: a GTA 5 "free roam" source tried
// once (DvIr0la3XcU) turned out to be mostly menus and map screens at the
// chosen timestamp, which compresses suspiciously small — a useful tell. The
// Fox GTA 6 upload (JP1hFy04VGk) was rejected the same way at 15:00.
