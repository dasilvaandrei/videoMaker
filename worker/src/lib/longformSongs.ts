// Song clips for the long-form videos, with the same Mac backup as the
// Roblox Shorts (lib/robloxSongs.ts):
//   1. publish-longform.ts (GitHub) uses stored clips, or downloads them.
//      If YouTube refuses, it leaves request files and postpones the episode.
//   2. fetch-longform-songs.ts (Mac, hourly) fulfils the requests over the
//      home connection and starts the workflow again.
// An episode's clips (about 20 MB) are deleted as soon as it is uploaded.

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { WaitingForMacError } from "./robloxSongs.js";
import { supabase } from "./supabase.js";
import { downloadYoutubeSection, ytdlpWithFallback } from "./ytdlp.js";

const execFileAsync = promisify(execFile);
const bucket = () => supabase.storage.from("media");
const FOLDER = "longform-songs";
const REQUESTS = `${FOLDER}/requests`;
/** After this many refusals in a row, the rest goes straight to the Mac. */
const GIVE_UP_AFTER = 2;

export interface ClipSpec {
  artist: string;
  title: string;
  youtubeId?: string;
  /** Seconds into the video; the most replayed part when missing. */
  start?: number;
  seconds: number;
  /** Added to the start, so the outro can continue where the title clip ended. */
  offset?: number;
}

export interface ClipRequest {
  slug: string;
  spec: ClipSpec;
  /** Set when re-making an already published episode, which needs its slug passed on. */
  rerun?: { publishAt?: string };
}

/** What's stored next to a clip. `failed`: the song can't be had at all, so go without it. */
interface ClipInfo {
  youtubeId?: string;
  failed?: string;
}

const keyOf = (s: ClipSpec) =>
  createHash("sha1")
    .update(JSON.stringify([s.artist, s.title, s.youtubeId ?? null, s.start ?? null, s.seconds, s.offset ?? 0]))
    .digest("hex")
    .slice(0, 16);
const clipPath = (slug: string, s: ClipSpec) => `${FOLDER}/${slug}/${keyOf(s)}.mp4`;
const infoPath = (slug: string, s: ClipSpec) => `${FOLDER}/${slug}/${keyOf(s)}.json`;
const requestPath = (r: ClipRequest) => `${REQUESTS}/${r.slug}__${keyOf(r.spec)}.json`;

async function put(path: string, body: Buffer, contentType: string) {
  const { error } = await bucket().upload(path, body, { contentType, upsert: true });
  if (error) throw new Error(`storage upload ${path}: ${error.message}`);
}
const putJson = (path: string, value: unknown) => put(path, Buffer.from(JSON.stringify(value)), "application/json");

async function get(path: string): Promise<Buffer> {
  const { data, error } = await bucket().download(path);
  if (error) throw new Error(`storage download ${path}: ${error.message}`);
  return Buffer.from(await data.arrayBuffer());
}

async function names(folder: string): Promise<string[]> {
  const { data, error } = await bucket().list(folder, { limit: 1000 });
  if (error) throw new Error(`storage list ${folder}: ${error.message}`);
  return (data ?? []).map((f) => f.name);
}

// ───────────── downloading ─────────────

async function ytdlpJson(target: string): Promise<any> {
  const j = JSON.parse(await ytdlpWithFallback(["--no-playlist", "--no-warnings", "-J", target]));
  return j.entries ? j.entries[0] : j;
}

/** The most replayed `seconds`-long stretch (YouTube heatmap), skipping the intro. */
function bestStart(info: any, seconds: number): number {
  const dur = Number(info.duration) || 200;
  const heat: { start_time: number; end_time: number; value: number }[] = info.heatmap ?? [];
  if (heat.length) {
    let best = -1;
    let bestAt = dur * 0.3;
    for (let t = Math.min(20, dur * 0.1); t + seconds < dur - 5; t += 1) {
      let v = 0;
      for (const h of heat) {
        const o = Math.min(t + seconds, h.end_time) - Math.max(t, h.start_time);
        if (o > 0) v += o * h.value;
      }
      if (v > best) {
        best = v;
        bestAt = t;
      }
    }
    return Math.round(bestAt);
  }
  return Math.round(Math.min(dur * 0.3, Math.max(0, dur - seconds - 5)));
}

/** Finds the song on YouTube and writes the cut, loudness-matched 720p clip to `out`. */
async function downloadClip(s: ClipSpec, out: string): Promise<{ youtubeId: string }> {
  let info: any;
  let id = s.youtubeId;
  if (!id) {
    info = await ytdlpJson(`ytsearch1:${s.artist} ${s.title} official video`);
    if (!info?.id) throw new Error(`no YouTube result for "${s.title}"`);
    id = info.id as string;
    console.log(`  "${s.title}" → ${id} (${info.title})`);
  }
  let start = s.start;
  if (start === undefined) {
    info ??= await ytdlpJson(`https://www.youtube.com/watch?v=${id}`);
    start = bestStart(info, s.seconds);
  }
  start += s.offset ?? 0;
  const dir = await mkdtemp(join(tmpdir(), "longform-song-"));
  try {
    const raw = join(dir, "raw.mp4");
    await downloadYoutubeSection(id, start, +(start + s.seconds + 0.6).toFixed(2), raw);
    await execFileAsync("ffmpeg", [
      "-hide_banner", "-v", "error", "-y",
      "-i", raw,
      "-vf", "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p",
      "-af", "loudnorm=I=-16:TP=-1.5",
      "-c:v", "libx264", "-crf", "23", "-preset", "veryfast",
      "-c:a", "aac", "-b:a", "160k", "-ar", "48000",
      "-t", String(s.seconds + 0.5),
      out,
    ]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  return { youtubeId: id };
}

// ───────────── GitHub side ─────────────

/**
 * Writes every clip to its `out`. Returns, in order, the YouTube id, or null
 * for a song that can't be had at all. Throws WaitingForMacError when YouTube
 * refused some of them, after asking the Mac for those.
 *
 * `local` (previews on the Mac) neither stores clips nor leaves requests.
 */
export async function getClips(
  slug: string,
  wanted: { spec: ClipSpec; out: string }[],
  opts: { local?: boolean; rerun?: ClipRequest["rerun"] } = {}
): Promise<(string | null)[]> {
  const stored = new Set(await names(`${FOLDER}/${slug}`));
  const ids: (string | null)[] = [];
  const missing: ClipSpec[] = [];
  let refusedInARow = 0;
  for (const { spec, out } of wanted) {
    if (stored.has(`${keyOf(spec)}.json`)) {
      const info = JSON.parse((await get(infoPath(slug, spec))).toString()) as ClipInfo;
      if (info.failed) console.warn(`::warning::going without "${spec.title}": ${info.failed}`);
      else await writeFile(out, await get(clipPath(slug, spec)));
      ids.push(info.failed ? null : info.youtubeId!);
      continue;
    }
    if (refusedInARow >= GIVE_UP_AFTER) {
      missing.push(spec);
      ids.push(null);
      continue;
    }
    let got: { youtubeId: string };
    try {
      got = await downloadClip(spec, out);
      refusedInARow = 0;
    } catch (err) {
      console.warn(`"${spec.title}": ${(err as Error).message.slice(-400)}`);
      refusedInARow++;
      missing.push(spec);
      ids.push(null);
      continue;
    }
    // Kept, so a second run doesn't depend on YouTube for this one again.
    if (!opts.local) await storeClip(slug, spec, out, got.youtubeId);
    ids.push(got.youtubeId);
  }
  if (missing.length === 0) return ids;
  if (opts.local) {
    console.warn(`going without ${missing.map((s) => `"${s.title}"`).join(", ")}`);
    return ids;
  }
  for (const spec of missing) {
    const r: ClipRequest = { slug, spec, rerun: opts.rerun };
    await putJson(requestPath(r), r);
  }
  throw new WaitingForMacError(`${missing.length} of ${wanted.length} songs couldn't be downloaded here; asked the Mac for them`);
}

async function storeClip(slug: string, spec: ClipSpec, file: string, youtubeId: string) {
  await put(clipPath(slug, spec), await readFile(file), "video/mp4");
  // Last: this file is what marks the clip as stored.
  await putJson(infoPath(slug, spec), { youtubeId } satisfies ClipInfo);
}

/** Deletes an uploaded episode's clips and any requests left for it. */
export async function removeClips(slug: string): Promise<void> {
  const paths = [
    ...(await names(`${FOLDER}/${slug}`)).map((n) => `${FOLDER}/${slug}/${n}`),
    ...(await names(REQUESTS)).filter((n) => n.startsWith(`${slug}__`)).map((n) => `${REQUESTS}/${n}`),
  ];
  if (paths.length === 0) return;
  const { error } = await bucket().remove(paths);
  if (error) throw new Error(`storage delete ${slug}: ${error.message}`);
}

// ───────────── Mac side ─────────────

export async function listClipRequests(): Promise<ClipRequest[]> {
  const files = (await names(REQUESTS)).filter((n) => n.endsWith(".json"));
  return Promise.all(files.map(async (n) => JSON.parse((await get(`${REQUESTS}/${n}`)).toString()) as ClipRequest));
}

export async function fulfil(r: ClipRequest): Promise<void> {
  if ((await names(`${FOLDER}/${r.slug}`)).includes(`${keyOf(r.spec)}.json`)) return;
  const dir = await mkdtemp(join(tmpdir(), "longform-clip-"));
  try {
    const out = join(dir, "clip.mp4");
    const { youtubeId } = await downloadClip(r.spec, out);
    await storeClip(r.slug, r.spec, out, youtubeId);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/**
 * Counts a failed try. After `max`, the episode goes ahead without the song;
 * returns true then. Each try is its own marker file: Storage serves stale
 * copies of rewritten files, and a retry on GitHub rewrites the request.
 */
export async function countFailure(r: ClipRequest, reason: string, max: number): Promise<boolean> {
  const marker = `${keyOf(r.spec)}.failed-`;
  const tries = (await names(`${FOLDER}/${r.slug}`)).filter((n) => n.startsWith(marker)).length + 1;
  if (tries >= max) {
    await putJson(infoPath(r.slug, r.spec), { failed: reason.slice(0, 300) } satisfies ClipInfo);
    return true;
  }
  await putJson(`${FOLDER}/${r.slug}/${marker}${tries}.json`, { reason: reason.slice(0, 300) });
  return false;
}

export async function clearClipRequests(requests: ClipRequest[]): Promise<void> {
  if (requests.length === 0) return;
  const { error } = await bucket().remove(requests.map(requestPath));
  if (error) throw new Error(`storage delete requests: ${error.message}`);
}
