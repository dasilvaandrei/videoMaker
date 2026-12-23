// One-off, run by hand: renders an artist-history composition to an MP4
// for manual upload in YouTube Studio (Studio uploads don't use the Data
// API quota the ranking pipeline needs). Media must exist first: see
// make-artist-history-media.ts.
//
//   npm run render-artist-history                          # Bad Bunny -> ~/Desktop
//   npm run render-artist-history -- ArtistHistory-BadBunnyTest out.mp4
//   npm run render-artist-history -- ArtistHistory-BadBunnyTest --frames 150,900
//
// Remotion writes full-range yuvj420p, which QuickTime refuses to play,
// so the render is re-encoded to standard tv-range yuv420p. The first
// pass goes to the temp dir at crf 23 to keep disk use down.

import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  const args = process.argv.slice(2);
  const id = args[0] && !args[0].startsWith("--") ? args[0] : "ArtistHistory-BadBunnyTest";
  const framesFlag = args.indexOf("--frames");

  const serveUrl = await bundle({
    entryPoint: path.join(__dirname, "../remotion/index.ts"),
    webpackOverride: (config) => ({
      ...config,
      resolve: { ...config.resolve, extensionAlias: { ".js": [".js", ".ts", ".tsx"] } },
    }),
  });
  // The bundle copies all of public/ into the temp dir, so always remove it.
  try {
    await render(serveUrl, id, args, framesFlag);
  } finally {
    rmSync(serveUrl, { recursive: true, force: true });
  }
}

async function render(serveUrl: string, id: string, args: string[], framesFlag: number) {
  const composition = await selectComposition({ serveUrl, id, inputProps: {} });

  // Spot-check stills instead of the whole video.
  if (framesFlag !== -1) {
    for (const frame of args[framesFlag + 1].split(",").map(Number)) {
      const output = path.join(os.tmpdir(), `${id}-${frame}.png`);
      await renderStill({ composition, serveUrl, output, inputProps: {}, frame });
      console.log(output);
    }
    return;
  }

  const out = args[1] ?? path.join(os.homedir(), "Desktop", `${id}.mp4`);
  const raw = path.join(os.tmpdir(), `${id}-raw.mp4`);
  await renderMedia({ composition, serveUrl, codec: "h264", crf: 23, outputLocation: raw, inputProps: {} });
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", raw, "-vf", "scale=in_range=pc:out_range=tv,format=yuv420p",
    "-c:v", "libx264", "-crf", "21", "-color_range", "tv", "-c:a", "aac", "-movflags", "+faststart", out]);
  rmSync(raw, { force: true });
  console.log(`rendered ${id} -> ${out}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
