// Song audio for the Roblox Shorts, kept in Supabase Storage so a run that
// YouTube refuses on GitHub can be finished by the operator's Mac:
//   1. publish-roblox-short.ts (GitHub) uses the stored copy, or downloads
//      it. If YouTube refuses, it leaves a request file and stops there.
//   2. fetch-roblox-songs.ts (Mac, hourly) fulfils the requests over the
//      home connection and starts the workflow again.
// Files are audio only (under 1 MB) and outside the folders that
// cleanup-published-storage.ts sweeps, so the shared background track is
// only ever downloaded once.

import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { supabase } from "./supabase.js";
import { downloadYoutubeSection } from "./ytdlp.js";

const execFileAsync = promisify(execFile);
const MEDIA_BUCKET = "media";
const FOLDER = "roblox-songs";
const REQUESTS = `${FOLDER}/requests`;

export interface SongSection {
  youtubeId: string;
  start: number;
  seconds: number;
}

/** A song is missing here and has been requested from the Mac. */
export class WaitingForMacError extends Error {}

const keyOf = (s: SongSection) => `${s.youtubeId}_${s.start}_${s.seconds}`;
const audioPath = (s: SongSection) => `${FOLDER}/${keyOf(s)}.m4a`;
const requestPath = (s: SongSection) => `${REQUESTS}/${keyOf(s)}.json`;

async function put(path: string, body: Buffer, contentType: string) {
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, body, { contentType, upsert: true });
  if (error) throw new Error(`storage upload ${path}: ${error.message}`);
}

export async function isStored(s: SongSection): Promise<boolean> {
  const { data, error } = await supabase.storage.from(MEDIA_BUCKET).list(FOLDER, { search: `${keyOf(s)}.m4a` });
  if (error) throw new Error(`storage list ${FOLDER}: ${error.message}`);
  return (data ?? []).some((f) => f.name === `${keyOf(s)}.m4a`);
}

/** Downloads the section from YouTube and stores it as loudness-matched audio. */
export async function downloadAndStore(s: SongSection): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "roblox-song-"));
  try {
    const raw = join(dir, "raw.mp4");
    const out = join(dir, "out.m4a");
    await downloadYoutubeSection(s.youtubeId, s.start, +(s.start + s.seconds).toFixed(2), raw);
    await execFileAsync("ffmpeg", ["-v", "error", "-y", "-i", raw, "-vn", "-af", "loudnorm=I=-16:TP=-1.5",
      "-c:a", "aac", "-b:a", "192k", "-ar", "48000", out]);
    await put(audioPath(s), await readFile(out), "audio/mp4");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Writes the section to `out`; throws WaitingForMacError if YouTube won't give it to this machine. */
export async function getSongSection(s: SongSection, out: string): Promise<void> {
  if (!(await isStored(s))) {
    try {
      await downloadAndStore(s);
    } catch (err) {
      console.warn(`${s.youtubeId}: ${(err as Error).message.slice(0, 400)}`);
      await put(requestPath(s), Buffer.from(JSON.stringify(s)), "application/json");
      throw new WaitingForMacError(`song ${s.youtubeId} couldn't be downloaded here; asked the Mac for it`);
    }
  }
  const { data, error } = await supabase.storage.from(MEDIA_BUCKET).download(audioPath(s));
  if (error) throw new Error(`storage download ${audioPath(s)}: ${error.message}`);
  await writeFile(out, Buffer.from(await data.arrayBuffer()));
}

export async function listRequests(): Promise<SongSection[]> {
  const { data, error } = await supabase.storage.from(MEDIA_BUCKET).list(REQUESTS, { limit: 100 });
  if (error) throw new Error(`storage list ${REQUESTS}: ${error.message}`);
  const requests: SongSection[] = [];
  for (const f of (data ?? []).filter((f) => f.name.endsWith(".json"))) {
    const { data: file, error: readError } = await supabase.storage.from(MEDIA_BUCKET).download(`${REQUESTS}/${f.name}`);
    if (readError) throw new Error(`storage download ${f.name}: ${readError.message}`);
    requests.push(JSON.parse(await file.text()) as SongSection);
  }
  return requests;
}

export async function clearRequests(sections: SongSection[]): Promise<void> {
  if (sections.length === 0) return;
  const { error } = await supabase.storage.from(MEDIA_BUCKET).remove(sections.map(requestPath));
  if (error) throw new Error(`storage delete requests: ${error.message}`);
}
