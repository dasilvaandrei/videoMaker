// Long-form artist stories: turns worker/longform/episodes/<slug>.json
// into a 16:9 pencil-sketch video and schedules it on YouTube.
//
//   1. Every song: the official video, the most replayed stretch (YouTube's
//      heatmap) cut out, loudness-normalized. If YouTube refuses this
//      machine, the operator's Mac fetches them and restarts the workflow
//      (lib/longformSongs.ts).
//   2. One ElevenLabs narration take for the whole episode, cut into
//      per-scene clips using the character timestamps (so drawings can
//      start on the word they illustrate).
//   3. Render the LongForm composition and the LongFormThumbnail still.
//   4. Upload private with publishAt = the next free Tuesday/Friday at
//      9 AM Pacific, set the thumbnail, record it in published.json.
//
//   npm run publish-longform                     # every unpublished episode
//   npm run publish-longform -- bad-bunny         # just this one (even if published)
//   npm run publish-longform -- bad-bunny --no-upload        # render to ~/Desktop
//   npm run publish-longform -- bad-bunny --stills 300,900   # spot-check frames
//   npm run publish-longform -- --catalog         # regenerate longform/catalog.json
//
// LONGFORM_KEEP_DIR=<dir> keeps a copy of the rendered video (the workflow
// uploads it as an artifact for review). LONGFORM_PUBLISH_AT=<ISO> overrides
// the schedule.

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { getClips, removeClips, type ClipRequest, type ClipSpec } from "../lib/longformSongs.js";
import { WaitingForMacError } from "../lib/robloxSongs.js";
import { setYoutubeThumbnail, uploadYoutubeVideo } from "../lib/youtube.js";
import { layoutLongForm, FPS, OUTRO_SECONDS, type LongFormProps, type LongFormScene, type LongFormSong, type LongFormThumbnailProps } from "../remotion/LongForm/LongForm.js";
import type { LongFormThumbVariantProps, ThumbVariant } from "../remotion/LongForm/Thumbnails.js";
import type { EpisodeElement } from "../remotion/LongForm/elements.js";
import { PERSON_OPTIONS, PROP_NAMES, type PersonOpts } from "../remotion/LongForm/catalog.js";
import { COLORS } from "../remotion/LongForm/sketch.js";
// @ts-ignore — plain JS so the cloud writer can run it without installing anything
import { checkEpisode, findPhrase } from "../../longform/check.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKER = path.join(__dirname, "../..");
const LONGFORM = path.join(WORKER, "longform");
const PUBLIC = path.join(WORKER, "public");

const SONG_SECONDS = 8;
const TITLE_SONG_SECONDS = 6;
const SLOT_DAYS = [2, 5]; // Tuesday, Friday
const SLOT_HOUR = 9; // America/Los_Angeles
const MIN_LEAD_HOURS = 3;
// A/B/C thumbnail test (YouTube Studio "Test & Compare"), chosen 2026-12-30:
// A is set on upload; all three are kept for the test.
const THUMB_TEST: ThumbVariant[] = ["split", "chalk", "torn"];

interface SongRef {
  title: string;
  artist?: string;
  youtubeId?: string;
  start?: number;
  seconds?: number;
}

interface EpisodeScene {
  chapter?: string;
  heading?: string;
  narration: string;
  elements: (EpisodeElement & { who?: string })[];
  song?: SongRef;
}

interface Episode {
  slug: string;
  artist: string;
  createdAt: string;
  voice: { id: string; name?: string };
  cast?: Record<string, PersonOpts>;
  /** Respellings the narrator reads instead, e.g. { "Tesfaye": "tes-FYE" }. */
  pronounce?: Record<string, string>;
  upload: { title: string; description: string; tags: string[] };
  thumbnail: {
    /** Old single-style thumbnail text, used only when before/after are missing. */
    hook?: string;
    /** The artist now (mic, sunglasses…). */
    person: PersonOpts & { who?: string };
    elements?: EpisodeElement[];
    /** The life before fame: year, short label, a prop, and optionally their look back then. */
    before?: { year: string; label: string; prop: string; person?: PersonOpts & { who?: string } };
    /** The peak: year and a short label ("SUPER BOWL"). */
    after?: { year: string; label: string };
  };
  titleSong: SongRef;
  outroSong?: SongRef;
  scenes: EpisodeScene[];
}

interface PublishedRecord {
  slug: string;
  artist: string;
  youtubeVideoId: string;
  publishAt: string;
  seconds: number;
  uploadedAt: string;
  /** Thumbnail styles rendered for the A/B/C test, A first (the one set on upload). */
  thumbnails?: string[];
}

const sh = (cmd: string, args: string[]) => execFileSync(cmd, args, { maxBuffer: 256 * 1024 * 1024 }).toString();
const ffmpeg = (args: string[]) => {
  try {
    execFileSync("ffmpeg", ["-hide_banner", "-v", "error", "-y", ...args], { maxBuffer: 64 * 1024 * 1024 });
  } catch (err: any) {
    throw new Error(`ffmpeg failed: ${err.stderr?.toString().slice(-800)}`);
  }
};
const duration = (file: string) => Number(sh("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).trim());

// ───────────── narration ─────────────

interface Alignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

async function narrate(ep: Episode, text: string, dir: string): Promise<{ file: string; align: Alignment }> {
  const file = path.join(dir, "narration.mp3");
  const alignFile = path.join(dir, "narration.json");
  // Reuse a take from an earlier local run of the same text (saves ElevenLabs characters).
  if (existsSync(file) && existsSync(alignFile)) {
    const cached = JSON.parse(readFileSync(alignFile, "utf8"));
    if (cached.text === text && cached.voice === ep.voice.id) {
      console.log("narration: reusing the earlier take");
      return { file, align: cached.alignment };
    }
  }
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error("ELEVENLABS_API_KEY is not set");
  console.log(`narration: ${text.length} characters with voice ${ep.voice.name ?? ep.voice.id}`);
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${ep.voice.id}/with-timestamps`, {
    method: "POST",
    headers: { "xi-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      model_id: "eleven_multilingual_v2",
      voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.35, use_speaker_boost: true, speed: 1.05 },
    }),
  });
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${await res.text()}`);
  const j: any = await res.json();
  writeFileSync(file, Buffer.from(j.audio_base64, "base64"));
  writeFileSync(alignFile, JSON.stringify({ text, voice: ep.voice.id, alignment: j.alignment }));
  return { file, align: j.alignment };
}

/**
 * The text the narrator actually reads: every `pronounce` key (whole words,
 * case-insensitive) swapped for its respelling, e.g. "Abel Tesfaye" →
 * "AH-bel tes-FYE". `at(i)` maps a character index in the original text to
 * the spoken text, so cues written against the original still line up.
 */
export function respell(text: string, pronounce: Record<string, string> = {}): { spoken: string; at: (i: number) => number } {
  const keys = Object.keys(pronounce).filter((k) => k.trim()).sort((a, b) => b.length - a.length);
  const map = new Array<number>(text.length + 1);
  if (!keys.length) {
    for (let i = 0; i <= text.length; i++) map[i] = i;
    return { spoken: text, at: (i) => map[Math.max(0, Math.min(text.length, i))] };
  }
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const lower = new Map(keys.map((k) => [k.toLowerCase(), pronounce[k]]));
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${keys.map(esc).join("|")})(?![\\p{L}\\p{N}])`, "giu");
  let spoken = "";
  let last = 0;
  const copy = (to: number) => {
    for (let i = last; i < to; i++) map[i] = spoken.length + (i - last);
    spoken += text.slice(last, to);
  };
  for (const m of text.matchAll(re)) {
    copy(m.index!);
    const rep = lower.get(m[0].toLowerCase()) ?? m[0];
    for (let k = 0; k < m[0].length; k++) map[m.index! + k] = spoken.length + Math.floor((k * rep.length) / m[0].length);
    spoken += rep;
    last = m.index! + m[0].length;
  }
  copy(text.length);
  map[text.length] = spoken.length;
  return { spoken, at: (i) => map[Math.max(0, Math.min(text.length, i))] };
}

/** Seconds at which character `i` of `text` is spoken. */
function timeAt(align: Alignment, text: string, i: number, end = false): number {
  const n = align.characters.length;
  // The alignment should be one entry per input character; if not, scale.
  const k = n === text.length ? i : Math.round((i / Math.max(1, text.length)) * n);
  const idx = Math.max(0, Math.min(n - 1, k));
  return end ? align.character_end_times_seconds[idx] : align.character_start_times_seconds[idx];
}

// ───────────── building the props ─────────────

const withCast = <T extends { who?: string }>(ep: Episode, p: T): T => (p.who && ep.cast?.[p.who] ? { ...ep.cast[p.who], ...p } : p);

interface Made {
  props: LongFormProps;
  thumb: LongFormThumbnailProps;
  /** Props for the A/B/C thumbnails (without `variant`), when the episode has before/after. */
  abc?: Omit<LongFormThumbVariantProps, "variant">;
  songs: { scene: number; title: string; youtubeId: string }[];
}

async function makeMedia(ep: Episode, clipOpts: { local: boolean; rerun?: ClipRequest["rerun"] }): Promise<Made> {
  const rel = `longform/${ep.slug}`;
  const dir = path.join(PUBLIC, rel);
  mkdirSync(dir, { recursive: true });

  // Every song first, before spending ElevenLabs characters on the
  // narration. Throws WaitingForMacError if YouTube refuses this machine.
  const spec = (s: SongRef, seconds: number, offset = 0): ClipSpec => ({
    artist: s.artist ?? ep.artist, title: s.title, youtubeId: s.youtubeId, start: s.start, seconds, offset,
  });
  const outroRef = ep.outroSong ?? ep.titleSong;
  const withSong = ep.scenes.flatMap((s, i) => (s.song ? [{ i, song: s.song }] : []));
  const [titleId, outroId, ...sceneIds] = await getClips(
    ep.slug,
    [
      { spec: spec(ep.titleSong, TITLE_SONG_SECONDS), out: path.join(dir, "title.mp4") },
      { spec: spec(outroRef, OUTRO_SECONDS, ep.outroSong ? 0 : TITLE_SONG_SECONDS), out: path.join(dir, "outro.mp4") },
      ...withSong.map(({ i, song }) => ({ spec: spec(song, song.seconds ?? SONG_SECONDS), out: path.join(dir, `song-${i}.mp4`) })),
    ],
    clipOpts
  );
  const songIds = new Map(withSong.map(({ i }, k) => [i, sceneIds[k]]));
  // The songs are half the video: don't schedule a version without them.
  const have = sceneIds.filter(Boolean).length;
  if (have < Math.ceil(withSong.length / 2)) {
    throw new Error(`only ${have}/${withSong.length} song clips exist; not making "${ep.artist}" without its music. Fix the songs in the episode file.`);
  }

  // narration, one take, cut per scene
  // The voice reads the respelled text; cues and scene cuts are worked out on
  // the original and mapped across.
  const joined = ep.scenes.map((s) => s.narration.trim()).join("\n\n");
  const said = respell(joined, ep.pronounce);
  const { file, align } = await narrate(ep, said.spoken, dir);
  const spokenAt = (i: number, end = false) => timeAt(align, said.spoken, said.at(i), end);
  const total = duration(file);
  const offsets: number[] = [];
  let o = 0;
  for (const s of ep.scenes) {
    offsets.push(o);
    o += s.narration.trim().length + 2;
  }
  const spoken = ep.scenes.map((s, i) => ({
    start: spokenAt(offsets[i]),
    end: spokenAt(offsets[i] + s.narration.trim().length - 1, true),
  }));
  const cuts = spoken.map((sp, i) => ({
    from: i === 0 ? 0 : (spoken[i - 1].end + sp.start) / 2,
    to: i === spoken.length - 1 ? total : (sp.end + spoken[i + 1].start) / 2,
  }));
  // trim the long breath between scenes: keep a little either side
  const trimmed = cuts.map((c, i) => ({
    from: Math.max(c.from, spoken[i].start - 0.2),
    to: Math.min(c.to, spoken[i].end + 0.35),
  }));

  const scenes: LongFormScene[] = [];
  const songs: Made["songs"] = [];
  for (const [i, s] of ep.scenes.entries()) {
    const vo = `${rel}/vo-${i}.mp3`;
    ffmpeg(["-ss", trimmed[i].from.toFixed(3), "-to", trimmed[i].to.toFixed(3), "-i", file, "-c:a", "libmp3lame", "-b:a", "160k", path.join(PUBLIC, vo)]);
    const voSeconds = duration(path.join(PUBLIC, vo));
    const text = s.narration.trim();
    const cueSec = (phrase?: string) => {
      if (!phrase) return undefined;
      const idx = findPhrase(text, phrase);
      if (idx < 0) return undefined;
      return Math.max(0, spokenAt(offsets[i] + idx) - trimmed[i].from);
    };
    const elements = s.elements.map((e) => {
      const el = withCast(ep, e);
      return { ...el, atSec: cueSec(e.at), move: e.move ? { ...e.move, atSec: cueSec(e.move.at) } : undefined };
    });
    let song: LongFormSong | undefined;
    const youtubeId = songIds.get(i);
    if (s.song && youtubeId) {
      const label = `${s.song.title} — ${s.song.artist ?? ep.artist}`;
      song = { src: `${rel}/song-${i}.mp4`, label, seconds: s.song.seconds ?? SONG_SECONDS };
      songs.push({ scene: i, title: label, youtubeId });
    }
    scenes.push({ heading: s.heading, vo, voSeconds, elements, song });
  }

  const titleSong: LongFormSong | undefined = titleId ? { src: `${rel}/title.mp4`, label: ep.titleSong.title, seconds: TITLE_SONG_SECONDS } : undefined;
  const outroSong: LongFormSong | undefined = outroId ? { src: `${rel}/outro.mp4`, label: outroRef.title, seconds: OUTRO_SECONDS } : undefined;

  const props: LongFormProps = { artist: ep.artist, scenes, titleSong, outroSong };
  const thumb: LongFormThumbnailProps = {
    artist: ep.artist,
    hook: ep.thumbnail.hook ?? "",
    person: withCast(ep, ep.thumbnail.person),
    elements: (ep.thumbnail.elements ?? []).map((e) => withCast(ep, e as EpisodeElement & { who?: string })),
  };
  const th = ep.thumbnail;
  let abc: Made["abc"];
  if (th.before && th.after) {
    const now = withCast(ep, th.person);
    // back then: their own look if given, else today's without the star props
    const { holding: _h, accessory: _a, ...plain } = now;
    abc = {
      artist: ep.artist,
      person: now,
      beforePerson: th.before.person ? withCast(ep, th.before.person) : { ...plain, expression: "neutral" },
      beforeProp: th.before.prop,
      beforeYear: th.before.year,
      beforeLabel: th.before.label,
      afterYear: th.after.year,
      afterLabel: th.after.label,
    };
  }
  writeFileSync(path.join(dir, "props.json"), JSON.stringify(props, null, 1));
  return { props, thumb, abc, songs };
}

// ───────────── render ─────────────

async function withBundle<T>(fn: (serveUrl: string) => Promise<T>): Promise<T> {
  const serveUrl = await bundle({
    entryPoint: path.join(__dirname, "../remotion/index.ts"),
    webpackOverride: (config) => ({ ...config, resolve: { ...config.resolve, extensionAlias: { ".js": [".js", ".ts", ".tsx"] } } }),
  });
  // The bundle copies all of public/ into the temp dir, so always remove it.
  try {
    return await fn(serveUrl);
  } finally {
    rmSync(serveUrl, { recursive: true, force: true });
  }
}

/** Renders the thumbnail(s): A, B, C for the test, or the old single style. Returns the files, A first. */
async function renderThumbs(serveUrl: string, made: Made, base: string): Promise<string[]> {
  const files: string[] = [];
  const jobs: { id: string; props: Record<string, unknown>; file: string }[] = made.abc
    ? THUMB_TEST.map((variant, i) => ({ id: "LongFormThumbVariant", props: { ...made.abc, variant }, file: `${base}-thumb-${"ABC"[i]}-${variant}.jpg` }))
    : [{ id: "LongFormThumbnail", props: made.thumb, file: `${base}-thumb.jpg` }];
  for (const j of jobs) {
    const composition = await selectComposition({ serveUrl, id: j.id, inputProps: j.props });
    await renderStill({ composition, serveUrl, output: j.file, inputProps: j.props, imageFormat: "jpeg", jpegQuality: 90 });
    files.push(j.file);
  }
  return files;
}

async function render(serveUrl: string, made: Made, out: string, stills?: number[]): Promise<string[]> {
  const composition = await selectComposition({ serveUrl, id: "LongForm", inputProps: made.props });
  const thumbs = await renderThumbs(serveUrl, made, out.replace(/\.mp4$/, ""));
  if (stills) {
    for (const frame of stills) {
      const file = path.join(path.dirname(out), `${path.basename(out, ".mp4")}-${frame}.png`);
      await renderStill({ composition, serveUrl, output: file, inputProps: made.props, frame });
      console.log(file);
    }
    return thumbs;
  }
  const raw = path.join(os.tmpdir(), "longform-raw.mp4");
  let last = 0;
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    crf: 20,
    outputLocation: raw,
    inputProps: made.props,
    onProgress: ({ progress }) => {
      if (progress - last >= 0.1) {
        last = progress;
        console.log(`render ${(progress * 100).toFixed(0)}%`);
      }
    },
  });
  // Remotion writes full-range yuvj420p; re-encode to standard tv-range yuv420p.
  ffmpeg(["-i", raw, "-vf", "scale=in_range=pc:out_range=tv,format=yuv420p", "-c:v", "libx264", "-crf", "20", "-preset", "medium", "-color_range", "tv", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out]);
  rmSync(raw, { force: true });
  return thumbs;
}

// ───────────── schedule + upload ─────────────

const LA = "America/Los_Angeles";

function laParts(d: Date) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: LA, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", hourCycle: "h23" }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return { y: get("year"), m: get("month") - 1, d: get("day"), h: get("hour") };
}

/** 9 AM Los Angeles time on a calendar date, as a UTC instant (DST-aware). */
function laNineAm(y: number, m: number, d: number): Date {
  for (const utcHour of [SLOT_HOUR + 7, SLOT_HOUR + 8]) {
    const t = new Date(Date.UTC(y, m, d, utcHour));
    if (laParts(t).h === SLOT_HOUR) return t;
  }
  throw new Error("couldn't place 9 AM Pacific");
}

/** The next Tuesday/Friday 9 AM Pacific at least a few hours out that no episode has taken. */
export function nextSlot(published: PublishedRecord[], now = new Date()): Date {
  const taken = new Set(published.map((p) => p.publishAt?.slice(0, 10)));
  const today = laParts(now);
  for (let i = 0; i < 60; i++) {
    const day = new Date(Date.UTC(today.y, today.m, today.d + i));
    if (!SLOT_DAYS.includes(day.getUTCDay())) continue;
    const t = laNineAm(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate());
    if (t.getTime() - now.getTime() < MIN_LEAD_HOURS * 3600_000) continue;
    if (taken.has(t.toISOString().slice(0, 10))) continue;
    return t;
  }
  throw new Error("no free slot in the next 60 days");
}

const stamp = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function description(ep: Episode, made: Made): string {
  const { pages } = layoutLongForm(made.props);
  const chapters: string[] = [];
  let lastAt = -100;
  for (const pg of pages) {
    if (pg.kind !== "scene") continue;
    const title = ep.scenes[pg.scene!].chapter ?? (pg.scene === 0 ? "Intro" : undefined);
    if (!title) continue;
    const at = pg.scene === 0 ? 0 : pg.from / FPS;
    if (at - lastAt < 10) continue; // YouTube wants chapters at least 10 s apart
    chapters.push(`${stamp(at)} ${title}`);
    lastAt = at;
  }
  const songs = made.songs.map((s) => `• ${s.title}: https://youtu.be/${s.youtubeId}`);
  return [
    ep.upload.description.trim(),
    chapters.length >= 3 ? `Chapters\n${chapters.join("\n")}` : "",
    songs.length ? `Songs in this video\n${songs.join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

async function publish(ep: Episode, made: Made, video: string, thumb: string, publishAt: Date): Promise<string> {
  const { videoId, actualPrivacyStatus } = await uploadYoutubeVideo(readFileSync(video), {
    title: ep.upload.title,
    description: description(ep, made),
    tags: ep.upload.tags,
    categoryId: "10",
    privacyStatus: "private",
    publishAt: publishAt.toISOString(),
  });
  console.log(`YouTube: https://youtu.be/${videoId} (${actualPrivacyStatus}, goes public ${publishAt.toISOString()})`);
  // waitForProcessing can't be used here: it reads the video with the API
  // key, which can't see a private/scheduled video, and the OAuth token only
  // has the upload scope. thumbnails.set does work with that scope, so just
  // retry it until YouTube accepts it.
  const image = readFileSync(thumb);
  for (let attempt = 1; ; attempt++) {
    try {
      await setYoutubeThumbnail(videoId, image);
      console.log("thumbnail set");
      break;
    } catch (err) {
      if (attempt >= 20) {
        console.warn(`::warning::thumbnail failed, set it in YouTube Studio: ${(err as Error).message}`);
        break;
      }
      await new Promise((r) => setTimeout(r, 30_000));
    }
  }
  return videoId;
}

// ───────────── main ─────────────

function writeCatalog() {
  const c = {
    _readme: "Generated from worker/src/remotion/LongForm/catalog.ts (npm run publish-longform -- --catalog). What an episode element may be.",
    elements: ["person", "text", "arrow", "bubble"],
    props: PROP_NAMES,
    textProps: ["store", "school", "studio", "calendar", "contract", "newspaper", "billboard", "sign", "ticket", "bank", "chart"],
    colors: Object.keys(COLORS),
    person: PERSON_OPTIONS,
  };
  writeFileSync(path.join(LONGFORM, "catalog.json"), JSON.stringify(c, null, 1) + "\n");
  console.log(`catalog.json: ${PROP_NAMES.length} props`);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--catalog")) return writeCatalog();
  const noUpload = args.includes("--no-upload");
  const stillsAt = args.indexOf("--stills");
  const stills = stillsAt >= 0 ? args[stillsAt + 1].split(",").map(Number) : undefined;
  const only = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--stills");

  const publishedPath = path.join(LONGFORM, "published.json");
  const published: PublishedRecord[] = existsSync(publishedPath) ? JSON.parse(readFileSync(publishedPath, "utf8")) : [];
  const epDir = path.join(LONGFORM, "episodes");
  const episodes: Episode[] = readdirSync(epDir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(path.join(epDir, f), "utf8")) as Episode)
    .filter((e) => (only ? e.slug === only : !published.some((p) => p.slug === e.slug)))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (!episodes.length) {
    console.log(only ? `No episode "${only}".` : "Nothing unpublished.");
    return;
  }

  let failed = 0;
  for (const ep of episodes) {
    console.log(`--- ${ep.artist} ---`);
    const { errors, warnings } = checkEpisode(ep);
    for (const w of warnings) console.warn(`  warning: ${w}`);
    if (errors.length) {
      console.error(`::error::${ep.slug} has errors:\n  ${errors.join("\n  ")}`);
      failed++;
      continue;
    }
    try {
      const made = await makeMedia(ep, {
        local: noUpload || !!stills,
        // Without its slug, the Mac's restart would skip an episode that's already published.
        rerun: published.some((p) => p.slug === ep.slug) ? { publishAt: process.env.LONGFORM_PUBLISH_AT || undefined } : undefined,
      });
      const outDir = noUpload || stills ? path.join(os.homedir(), "Desktop") : os.tmpdir();
      const out = path.join(outDir, `longform-${ep.slug}.mp4`);
      const thumbs = await withBundle((url) => render(url, made, out, stills));
      if (stills) continue;
      console.log(`rendered ${out} (${(duration(out) / 60).toFixed(1)} min)`);
      if (process.env.LONGFORM_KEEP_DIR) {
        mkdirSync(process.env.LONGFORM_KEEP_DIR, { recursive: true });
        copyFileSync(out, path.join(process.env.LONGFORM_KEEP_DIR, path.basename(out)));
        for (const t of thumbs) copyFileSync(t, path.join(process.env.LONGFORM_KEEP_DIR, path.basename(t)));
      }
      if (noUpload) continue;
      const publishAt = process.env.LONGFORM_PUBLISH_AT ? new Date(process.env.LONGFORM_PUBLISH_AT) : nextSlot(published);
      const videoId = await publish(ep, made, out, thumbs[0], publishAt);
      published.push({
        slug: ep.slug,
        artist: ep.artist,
        youtubeVideoId: videoId,
        publishAt: publishAt.toISOString(),
        seconds: Math.round(duration(out)),
        uploadedAt: new Date().toISOString(),
        ...(made.abc ? { thumbnails: THUMB_TEST } : {}),
      });
      // Studio-only steps the API can't do: a warning on the run, plus a
      // checklist in the run's summary page.
      const studio = `https://studio.youtube.com/video/${videoId}`;
      const todo = [
        `End screen: ${studio}/editor → End screen → Import from video (last long-form) → Save. Or ask Claude to do it in Chrome.`,
        ...(made.abc ? [`Thumbnail test: ${studio}/edit → Thumbnail → Test & Compare → upload A, B, C from the longform-thumbnails artifact.`] : []),
      ];
      console.warn(`::warning title=${ep.artist}: finish in YouTube Studio::${todo.join(" | ")}`);
      if (process.env.GITHUB_STEP_SUMMARY) {
        writeFileSync(
          process.env.GITHUB_STEP_SUMMARY,
          `### ${ep.artist}: to do in YouTube Studio before ${publishAt.toISOString()}\n\n${todo.map((t) => `- [ ] ${t}`).join("\n")}\n\n`,
          { flag: "a" }
        );
      }
      writeFileSync(publishedPath, JSON.stringify(published, null, 2) + "\n");
      await removeClips(ep.slug).catch((err) => console.warn(`::warning::stored clips not deleted: ${(err as Error).message}`));
      rmSync(out, { force: true });
      for (const t of thumbs) rmSync(t, { force: true });
      rmSync(path.join(PUBLIC, "longform", ep.slug), { recursive: true, force: true });
    } catch (err) {
      if (err instanceof WaitingForMacError) {
        // Not a failure: fetch-longform-songs.ts starts this workflow again.
        console.warn(`::warning::${ep.slug} is waiting: ${err.message}`);
        continue;
      }
      console.error(`::error::${ep.slug} failed: ${(err as Error).stack}`);
      failed++;
    }
  }
  if (failed) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
