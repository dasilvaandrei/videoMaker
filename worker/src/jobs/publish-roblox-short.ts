// Finishes and publishes the Roblox origin Shorts that the daily cloud
// Claude session has made clips for (see worker/roblox/README.md).
//
// For every worker/roblox/made/<slug>.json not yet in published.json:
//   1. downloads the Higgsfield clips (and the Higgsfield narration, for
//      entries whose voice is a Higgsfield preset),
//   2. makes the narration with ElevenLabs instead when the entry's voice
//      is an ElevenLabs one (word timestamps come with it),
//   3. shortens long pauses (keeping the dramatic one before the name)
//      and times the caption words,
//   4. downloads the background track (queue.json's "background", the same
//      one under every Short, quiet until "Congratulations") and the biggest
//      song (plays after the name) with yt-dlp,
//   5. renders the "RobloxShort" composition, uploads to YouTube, and sends
//      a TikTok inbox draft (a TikTok failure only warns),
//   6. records it in published.json (the workflow commits that to main).
//
//   npm run publish-roblox-short                        # everything made, not published
//   npm run publish-roblox-short -- drake               # one slug
//   npm run publish-roblox-short -- drake --no-upload   # render to ~/Desktop only (local test)
//   npm run publish-roblox-short -- [slug] --thumbnails # redo the thumbnails of published Shorts

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { getSongSection, WaitingForMacError, type SongSection } from "../lib/robloxSongs.js";
import { setYoutubeThumbnail, uploadYoutubeVideo, waitForProcessing } from "../lib/youtube.js";
import { refreshAccessToken, uploadVideoToInbox } from "../lib/tiktok.js";
// @ts-ignore — plain JS so the cloud session can run it without installing anything
import { checkScript } from "../../roblox/check.mjs";
import type { Face, RobloxThumbProps } from "../remotion/RobloxShort/RobloxThumb.js";
import type { RobloxShortProps, RobloxShot, RobloxWord } from "../remotion/RobloxShort/RobloxShort.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKER = path.join(__dirname, "../..");
const ROBLOX = path.join(WORKER, "roblox");
const PUBLIC = path.join(WORKER, "public");

const SONG_SECONDS = 5.5;
// Shorts must stay under 30 s; narration longer than this gets sped up a little.
const MAX_VO_SECONDS = 23.5;
// Fixed, so every Short shares one stored background file. Long enough for
// any narration (the background stops at "Congratulations").
const BG_SECONDS = 30;

interface QueueEntry {
  slug: string;
  artist: string;
  voice: { engine: "elevenlabs" | "higgsfield"; id: string; name: string };
  script: string;
  display: Record<string, string>;
  /** Hometown and real/stage names, never spoken before the reveal. */
  secret?: string[];
  shots: { from: string }[];
  breakout?: { title: string; youtubeId: string; start: number };
  biggest: { title: string; youtubeId: string; start: number };
  upload: { title: string; description: string; tags: string[]; thumbnail: { hook: string; shot: number } };
}

/** The track under every Short's narration (a Roblox-video staple). */
interface Background {
  title: string;
  youtubeId: string;
  start: number;
  volume: number;
}

interface Manifest {
  slug: string;
  madeAt: string;
  clips: string[];
  voiceUrl?: string;
  /** Where the artist's face is in the thumbnail's two shots (see RobloxThumb.tsx). */
  faces?: { before: Face; after: Face };
}

interface PublishedRecord {
  slug: string;
  artist: string;
  voice: string;
  youtubeVideoId: string;
  tiktokDraft: boolean;
  publishedAt: string;
}

const sh = (cmd: string, args: string[]) => execFileSync(cmd, args, { maxBuffer: 64 * 1024 * 1024 }).toString();
// ffmpeg prints filter output (silencedetect) on stderr
const ffmpegErr = (args: string[]): string => {
  try {
    const r = execFileSync("sh", ["-c", 'ffmpeg -hide_banner "$@" 2>&1', "ffmpeg", ...args], { maxBuffer: 64 * 1024 * 1024 });
    return r.toString();
  } catch (err: any) {
    throw new Error(`ffmpeg failed: ${err.stdout?.toString().slice(-800)}`);
  }
};
const duration = (file: string) =>
  Number(sh("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).trim());

async function download(url: string, out: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download ${url}: ${res.status}`);
  writeFileSync(out, Buffer.from(await res.arrayBuffer()));
}

// ---------- narration ----------

async function elevenLabsVoice(voiceId: string, text: string, out: string): Promise<RobloxWord[]> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error("ELEVENLABS_API_KEY is not set");
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps`, {
    method: "POST",
    headers: { "xi-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      model_id: "eleven_multilingual_v2",
      voice_settings: { stability: 0.35, similarity_boost: 0.8, style: 0.6, use_speaker_boost: true, speed: 1.12 },
    }),
  });
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${await res.text()}`);
  const j: any = await res.json();
  writeFileSync(out, Buffer.from(j.audio_base64, "base64"));
  const a = j.alignment;
  const words: RobloxWord[] = [];
  let cur = "";
  let s = 0;
  a.characters.forEach((c: string, i: number) => {
    if (c === " ") {
      if (cur) words.push({ w: cur, s, e: a.character_end_times_seconds[i - 1] });
      cur = "";
      return;
    }
    if (!cur) s = a.character_start_times_seconds[i];
    cur += c;
  });
  if (cur) words.push({ w: cur, s, e: a.character_end_times_seconds.at(-1) });
  return words;
}

function silences(file: string, minSeconds: number): [number, number][] {
  const err = ffmpegErr(["-i", file, "-af", `silencedetect=noise=-35dB:d=${minSeconds}`, "-f", "null", "-"]);
  const starts = [...err.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Number(m[1]));
  const ends = [...err.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  const dur = duration(file);
  return starts.map((s, i) => [Math.max(0, s), ends[i] ?? dur]);
}

/**
 * Cuts pauses down to a breath: leading silence goes, internal pauses over
 * 0.3 s become 0.15 s, except the last one (the "you just made… <name>"
 * beat), which keeps up to 0.75 s. Returns a mapper from old to new time.
 */
function tightenPauses(input: string, output: string): (t: number) => number {
  const dur = duration(input);
  const sil = silences(input, 0.3);
  const lastInternal = sil.filter(([s, e]) => s > 0.02 && e < dur - 0.02).at(-1);
  const segs: [number, number][] = [];
  let t = 0;
  for (const pause of sil) {
    const [s, e] = pause;
    if (s <= 0.02) {
      t = Math.max(0, e - 0.05); // leading silence
      continue;
    }
    if (e >= dur - 0.02) {
      segs.push([t, Math.min(dur, s + 0.3)]); // trailing silence
      t = dur;
      continue;
    }
    const keep = pause === lastInternal ? Math.min(e - s, 0.75) : 0.15;
    if (e - s <= keep) continue;
    segs.push([t, s + keep]);
    t = e;
  }
  if (t < dur) segs.push([t, dur]);
  const filter =
    segs.map(([a, b], i) => `[0:a]atrim=${a.toFixed(3)}:${b.toFixed(3)},asetpts=PTS-STARTPTS[a${i}]`).join(";") +
    `;${segs.map((_, i) => `[a${i}]`).join("")}concat=n=${segs.length}:v=0:a=1[out]`;
  ffmpegErr(["-y", "-i", input, "-filter_complex", filter, "-map", "[out]", "-c:a", "libmp3lame", "-b:a", "192k", output]);
  return (x: number) => {
    let acc = 0;
    for (const [a, b] of segs) {
      if (x < a) return acc;
      if (x <= b) return acc + (x - a);
      acc += b - a;
    }
    return acc;
  };
}

/** Speeds the narration up (≤15 %) if it would push the Short past 30 s. Returns the factor. */
function fitLength(file: string): number {
  const d = duration(file);
  if (d <= MAX_VO_SECONDS) return 1;
  const tempo = Math.min(1.15, d / MAX_VO_SECONDS);
  const tmp = file.replace(/\.mp3$/, ".fast.mp3");
  ffmpegErr(["-y", "-i", file, "-af", `atempo=${tempo.toFixed(4)}`, "-c:a", "libmp3lame", "-b:a", "192k", tmp]);
  renameSync(tmp, file);
  console.log(`narration ${d.toFixed(1)} s, sped up x${tempo.toFixed(3)}`);
  return tempo;
}

/**
 * Word times for a narration with no timestamps (Higgsfield voices): find the
 * speech blocks, put the artist's name in the last block, and spread the
 * other words over the rest of the speech in proportion to their length.
 */
function alignWords(file: string, text: string, nameWordCount: number): RobloxWord[] {
  const dur = duration(file);
  const sil = silences(file, 0.1);
  const speech: [number, number][] = [];
  let t = 0;
  for (const [s, e] of sil) {
    if (s > t + 0.02) speech.push([t, s]);
    t = e;
  }
  if (t < dur - 0.02) speech.push([t, dur]);
  const tokens = text.split(/\s+/).filter(Boolean);
  const weight = (w: string) => w.replace(/[^\p{L}\p{N}]/gu, "").length + 1.5;
  const spread = (words: string[], blocks: [number, number][]): RobloxWord[] => {
    const total = blocks.reduce((a, [s, e]) => a + (e - s), 0);
    const toReal = (x: number) => {
      for (const [s, e] of blocks) {
        if (x <= e - s) return s + x;
        x -= e - s;
      }
      return blocks.at(-1)![1];
    };
    const sum = words.reduce((a, w) => a + weight(w), 0);
    let acc = 0;
    return words.map((w) => {
      const s = toReal((acc / sum) * total);
      acc += weight(w);
      return { w, s: +s.toFixed(2), e: +toReal((acc / sum) * total - 0.01).toFixed(2) };
    });
  };
  if (speech.length < 2) return spread(tokens, speech.length ? speech : [[0, dur]]);
  const head = tokens.slice(0, tokens.length - nameWordCount);
  const name = tokens.slice(tokens.length - nameWordCount);
  return [...spread(head, speech.slice(0, -1)), ...spread(name, speech.slice(-1))];
}

// ---------- timeline ----------

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

function findPhrase(words: RobloxWord[], phrase: string, fromIdx: number): number {
  const want = phrase.split(/\s+/).map(norm).filter(Boolean);
  for (let i = fromIdx; i <= words.length - want.length; i++) {
    if (want.every((w, k) => norm(words[i + k].w) === w)) return i;
  }
  throw new Error(`shot cue "${phrase}" not found in the narration after word ${fromIdx}`);
}

function buildProps(entry: QueueEntry, words: RobloxWord[], clipDurations: number[], bg: Background): RobloxShortProps {
  const madeIdx = words.map((w) => norm(w.w)).lastIndexOf("made");
  const congratsIdx = words.findIndex((w) => norm(w.w) === "congratulations");
  if (madeIdx === -1 || congratsIdx === -1 || madeIdx === words.length - 1) {
    throw new Error(`${entry.slug}: script must end "Congratulations, you just made... ${entry.artist}."`);
  }
  const titleAt = words[madeIdx + 1].s;
  const songAt = +(words.at(-1)!.e + 0.1).toFixed(2);
  const end = songAt + SONG_SECONDS + 0.3;

  let at = 0;
  const starts = entry.shots.map((shot, i) => {
    if (i === 0) return 0;
    at = findPhrase(words, shot.from, at);
    return Math.max(0, +(words[at].s - 0.05).toFixed(2));
  });
  const shots: RobloxShot[] = starts.map((start, i) => {
    const last = i === starts.length - 1;
    const stop = last ? end : starts[i + 1];
    const span = stop - start;
    // slow a clip down rather than let it run out before its shot ends
    const rate = Math.max(0.45, Math.min(1, (clipDurations[i] - 0.1) / span));
    return {
      src: `roblox/${entry.slug}/shot${i}.mp4`,
      start,
      end: +stop.toFixed(2),
      ...(rate < 1 ? { rate: +rate.toFixed(3) } : {}),
      ...(last ? { zoom: [1.0, 1.3] as [number, number] } : {}),
    };
  });

  return {
    shots,
    voSrc: `roblox/${entry.slug}/vo.mp3`,
    words: words.map((w) => ({ ...w, w: entry.display[w.w] ?? w.w })),
    title: entry.artist,
    titleAt,
    songSrc: `roblox/${entry.slug}/song.m4a`,
    songAt,
    songSeconds: SONG_SECONDS,
    songLabel: entry.biggest.title,
    guessWho: !entry.upload.title.includes(entry.artist),
    bgSrc: `roblox/${entry.slug}/bg.m4a`,
    bgVolume: bg.volume,
    bgUntil: +Math.max(1, words[congratsIdx].s - 0.1).toFixed(2),
  };
}

/** Gets both songs. Tries both even if one is refused, so the Mac is asked for everything at once. */
async function getSongs(entry: QueueEntry, bg: Background, dir: string) {
  const wanted: [SongSection, string][] = [
    [{ youtubeId: bg.youtubeId, start: bg.start, seconds: BG_SECONDS }, "bg.m4a"],
    [{ youtubeId: entry.biggest.youtubeId, start: entry.biggest.start, seconds: SONG_SECONDS + 0.5 }, "song.m4a"],
  ];
  let waiting: WaitingForMacError | null = null;
  for (const [section, file] of wanted) {
    try {
      await getSongSection(section, path.join(dir, file));
    } catch (err) {
      if (!(err instanceof WaitingForMacError)) throw err;
      waiting = err;
    }
  }
  if (waiting) throw waiting;
}

// ---------- main ----------

async function makeMedia(entry: QueueEntry, manifest: Manifest, bg: Background): Promise<RobloxShortProps> {
  if (manifest.clips.length !== entry.shots.length) {
    throw new Error(`${entry.slug}: manifest has ${manifest.clips.length} clips, queue entry has ${entry.shots.length} shots`);
  }
  const dir = path.join(PUBLIC, "roblox", entry.slug);
  mkdirSync(dir, { recursive: true });
  const tmp = path.join(os.tmpdir(), `roblox-${entry.slug}`);
  mkdirSync(tmp, { recursive: true });

  // First, because the narration below is paid for on every attempt.
  await getSongs(entry, bg, dir);

  const clipDurations: number[] = [];
  for (const [i, url] of manifest.clips.entries()) {
    const out = path.join(dir, `shot${i}.mp4`);
    await download(url, out);
    clipDurations.push(duration(out));
  }

  const raw = path.join(tmp, "vo-raw.mp3");
  let stamped: RobloxWord[] | null = null;
  if (entry.voice.engine === "elevenlabs") {
    stamped = await elevenLabsVoice(entry.voice.id, entry.script, raw);
  } else {
    if (!manifest.voiceUrl) throw new Error(`${entry.slug}: Higgsfield voice entry but no voiceUrl in the manifest`);
    await download(manifest.voiceUrl, raw);
  }
  const vo = path.join(dir, "vo.mp3");
  const remap = tightenPauses(raw, vo);
  const tempo = fitLength(vo);
  const words = stamped
    ? stamped.map((w) => ({ w: w.w, s: +(remap(w.s) / tempo).toFixed(2), e: +(remap(w.e) / tempo).toFixed(2) }))
    : alignWords(vo, entry.script, entry.artist.split(/\s+/).length);

  const props = buildProps(entry, words, clipDurations, bg);
  rmSync(tmp, { recursive: true, force: true });
  writeFileSync(path.join(dir, "props.json"), JSON.stringify(props, null, 1));
  return props;
}

const thumbProps = (entry: QueueEntry, manifest: Manifest, folder = `roblox/${entry.slug}`): RobloxThumbProps => ({
  before: `${folder}/shot${entry.upload.thumbnail.shot}.mp4`,
  after: `${folder}/shot${entry.shots.length - 1}.mp4`,
  // Without a measurement, assume about the middle, where most shots have it.
  beforeFace: manifest.faces?.before ?? [0.5, 0.45, 0.08],
  afterFace: manifest.faces?.after ?? [0.5, 0.47, 0.05],
  hook: entry.upload.thumbnail.hook,
  // No point hiding a name that's in the title.
  name: entry.upload.title.includes(entry.artist) ? entry.artist : "???",
});

async function withBundle(fn: (serveUrl: string) => Promise<void>) {
  const serveUrl = await bundle({
    entryPoint: path.join(__dirname, "../remotion/index.ts"),
    webpackOverride: (config) => ({
      ...config,
      resolve: { ...config.resolve, extensionAlias: { ".js": [".js", ".ts", ".tsx"] } },
    }),
  });
  // The bundle copies all of public/ into the temp dir, so always remove it.
  try {
    await fn(serveUrl);
  } finally {
    rmSync(serveUrl, { recursive: true, force: true });
  }
}

async function renderThumb(serveUrl: string, props: RobloxThumbProps, out: string) {
  const composition = await selectComposition({ serveUrl, id: "RobloxThumb", inputProps: props });
  await renderStill({ composition, serveUrl, output: out, inputProps: props, imageFormat: "jpeg", jpegQuality: 88 });
}

async function render(props: RobloxShortProps, out: string, thumb: RobloxThumbProps, thumbOut: string) {
  await withBundle(async (serveUrl) => {
    await renderThumb(serveUrl, thumb, thumbOut);
    const composition = await selectComposition({ serveUrl, id: "RobloxShort", inputProps: props });
    const raw = path.join(os.tmpdir(), "roblox-raw.mp4");
    await renderMedia({ composition, serveUrl, codec: "h264", crf: 20, outputLocation: raw, inputProps: props });
    // Remotion writes full-range yuvj420p; re-encode to standard tv-range yuv420p.
    sh("ffmpeg", ["-v", "error", "-y", "-i", raw, "-vf", "scale=in_range=pc:out_range=tv,format=yuv420p",
      "-c:v", "libx264", "-crf", "20", "-color_range", "tv", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out]);
    rmSync(raw, { force: true });
  });
}

/** Redoes the thumbnails of Shorts that are already up. */
async function redoThumbnails(jobs: { entry: QueueEntry; manifest: Manifest; videoId: string }[], noUpload: boolean) {
  // Its own folder, so a local render's media isn't touched.
  const folderOf = (e: QueueEntry) => `roblox/_thumbs/${e.slug}`;
  for (const { entry, manifest } of jobs) {
    const dir = path.join(PUBLIC, folderOf(entry));
    mkdirSync(dir, { recursive: true });
    for (const i of new Set([entry.upload.thumbnail.shot, entry.shots.length - 1])) await download(manifest.clips[i], path.join(dir, `shot${i}.mp4`));
  }
  await withBundle(async (serveUrl) => {
    for (const { entry, manifest, videoId } of jobs) {
      const out = path.join(noUpload ? path.join(os.homedir(), "Desktop") : os.tmpdir(), `roblox-${entry.slug}-thumb.jpg`);
      await renderThumb(serveUrl, thumbProps(entry, manifest, folderOf(entry)), out);
      if (noUpload) {
        console.log(out);
        continue;
      }
      await setYoutubeThumbnail(videoId, readFileSync(out));
      console.log(`thumbnail set on ${entry.slug} (${videoId})`);
      rmSync(out, { force: true });
    }
  });
  rmSync(path.join(PUBLIC, "roblox/_thumbs"), { recursive: true, force: true });
}

async function publish(entry: QueueEntry, file: string, thumb: string): Promise<{ videoId: string; tiktok: boolean }> {
  const video = readFileSync(file);
  const privacyStatus = (process.env.YOUTUBE_UPLOAD_PRIVACY_STATUS || "public") as "public" | "private" | "unlisted";
  const { videoId, actualPrivacyStatus } = await uploadYoutubeVideo(video, {
    title: entry.upload.title,
    description: entry.upload.description,
    tags: entry.upload.tags,
    categoryId: "10", // Music
    privacyStatus,
  });
  console.log(`YouTube: https://youtube.com/shorts/${videoId} (${actualPrivacyStatus})`);
  if (actualPrivacyStatus !== privacyStatus) console.warn(`::warning::asked for ${privacyStatus}, YouTube saved ${actualPrivacyStatus}`);

  try {
    // One set before processing ends may not stick on a Short.
    if (!(await waitForProcessing(videoId))) console.warn(`${videoId} still processing after 5 min, setting the thumbnail anyway`);
    await setYoutubeThumbnail(videoId, readFileSync(thumb));
    console.log("thumbnail set");
  } catch (err) {
    console.warn(`::warning::thumbnail failed for ${entry.slug}: ${(err as Error).message}`);
  }

  let tiktok = false;
  try {
    const refresh = process.env.TIKTOK_REFRESH_TOKEN;
    if (!refresh) throw new Error("TIKTOK_REFRESH_TOKEN not set");
    const tokens = await refreshAccessToken(refresh);
    await uploadVideoToInbox(tokens.accessToken, video);
    tiktok = true;
    console.log("TikTok: draft sent to the inbox");
  } catch (err) {
    console.warn(`::warning::TikTok inbox draft failed for ${entry.slug}: ${(err as Error).message}`);
  }
  return { videoId, tiktok };
}

async function main() {
  const args = process.argv.slice(2);
  const noUpload = args.includes("--no-upload");
  const only = args.find((a) => !a.startsWith("--"));

  const queueFile = JSON.parse(readFileSync(path.join(ROBLOX, "queue.json"), "utf8"));
  const queue: QueueEntry[] = queueFile.entries;
  const background: Background = queueFile.background;
  if (!background?.youtubeId) throw new Error("queue.json needs a \"background\" track");
  const publishedPath = path.join(ROBLOX, "published.json");
  const published: PublishedRecord[] = existsSync(publishedPath) ? JSON.parse(readFileSync(publishedPath, "utf8")) : [];
  const madeDir = path.join(ROBLOX, "made");
  const manifests: Manifest[] = (existsSync(madeDir) ? readdirSync(madeDir) : [])
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(path.join(madeDir, f), "utf8")) as Manifest)
    .filter((m) => (only ? m.slug === only : !published.some((p) => p.slug === m.slug)))
    .sort((a, b) => a.madeAt.localeCompare(b.madeAt));

  if (args.includes("--thumbnails")) {
    const jobs = published
      .filter((p) => !only || p.slug === only)
      .flatMap((p) => {
        const entry = queue.find((e) => e.slug === p.slug);
        const file = path.join(madeDir, `${p.slug}.json`);
        return entry && existsSync(file) ? [{ entry, manifest: JSON.parse(readFileSync(file, "utf8")) as Manifest, videoId: p.youtubeVideoId }] : [];
      });
    return redoThumbnails(jobs, noUpload);
  }

  if (!manifests.length) {
    console.log("Nothing made and unpublished.");
    return;
  }
  let failed = 0;
  for (const manifest of manifests) {
    const entry = queue.find((e) => e.slug === manifest.slug);
    if (!entry) {
      console.error(`::error::${manifest.slug} is in made/ but not in queue.json`);
      failed++;
      continue;
    }
    try {
      console.log(`--- ${entry.artist} (${entry.voice.name}) ---`);
      const problems: string[] = checkScript(entry);
      if (problems.length) throw new Error(`script gives the artist away: ${problems.join("; ")}`);
      const props = await makeMedia(entry, manifest, background);
      const out = noUpload
        ? path.join(os.homedir(), "Desktop", `roblox-${entry.slug}.mp4`)
        : path.join(os.tmpdir(), `roblox-${entry.slug}.mp4`);
      const thumb = out.replace(/\.mp4$/, "-thumb.jpg");
      await render(props, out, thumbProps(entry, manifest), thumb);
      console.log(`rendered ${out} (${duration(out).toFixed(1)} s)`);
      if (noUpload) continue;
      const { videoId, tiktok } = await publish(entry, out, thumb);
      published.push({
        slug: entry.slug,
        artist: entry.artist,
        voice: entry.voice.name,
        youtubeVideoId: videoId,
        tiktokDraft: tiktok,
        publishedAt: new Date().toISOString(),
      });
      writeFileSync(publishedPath, JSON.stringify(published, null, 2) + "\n");
      rmSync(out, { force: true });
      rmSync(thumb, { force: true });
      rmSync(path.join(PUBLIC, "roblox", entry.slug), { recursive: true, force: true });
    } catch (err) {
      if (err instanceof WaitingForMacError) {
        // Not a failure: fetch-roblox-songs.ts starts this workflow again.
        console.warn(`::warning::${entry.slug} is waiting: ${err.message}`);
        continue;
      }
      console.error(`::error::${entry.slug} failed: ${(err as Error).stack}`);
      failed++;
    }
  }
  if (failed) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
