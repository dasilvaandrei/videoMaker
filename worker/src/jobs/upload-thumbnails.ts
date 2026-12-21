// Syncs the repo-root thumbnails/ folder (PNG/JPG, kept out of git) to
// Supabase Storage media/thumbnails/ as 1080x1920 JPEGs. publish-post.ts
// picks one of these at random for each YouTube upload. Files removed
// locally are removed from Storage too, so the folder is the source of
// truth.
//
//   npm run upload-thumbnails

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, parse } from "node:path";
import { supabase } from "../lib/supabase.js";

const execFileAsync = promisify(execFile);
const MEDIA_BUCKET = "media";
export const THUMBNAIL_FOLDER = "thumbnails";
const LOCAL_DIR = new URL("../../../thumbnails/", import.meta.url).pathname;

function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export async function uploadThumbnails(): Promise<void> {
  const files = (await readdir(LOCAL_DIR)).filter((f) => /\.(png|jpe?g)$/i.test(f));
  if (files.length === 0) throw new Error(`no PNG/JPG images in ${LOCAL_DIR}`);

  const dir = await mkdtemp(join(tmpdir(), "thumbs-"));
  const uploaded = new Set<string>();
  try {
    for (const file of files) {
      const out = join(dir, `${slug(parse(file).name)}.jpg`);
      await execFileAsync("ffmpeg", [
        "-y", "-v", "error", "-i", join(LOCAL_DIR, file),
        "-vf", "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920",
        "-q:v", "3", out,
      ]);
      const path = `${THUMBNAIL_FOLDER}/${parse(out).base}`;
      const buffer = await readFile(out);
      const { error } = await supabase.storage
        .from(MEDIA_BUCKET)
        .upload(path, buffer, { contentType: "image/jpeg", upsert: true });
      if (error) throw error;
      uploaded.add(path);
      console.log(`uploaded ${path} (${Math.round(buffer.length / 1024)} KB)`);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }

  const { data: existing, error: listError } = await supabase.storage.from(MEDIA_BUCKET).list(THUMBNAIL_FOLDER, { limit: 1000 });
  if (listError) throw listError;
  const stale = (existing ?? []).map((f) => `${THUMBNAIL_FOLDER}/${f.name}`).filter((p) => !uploaded.has(p));
  if (stale.length > 0) {
    const { error } = await supabase.storage.from(MEDIA_BUCKET).remove(stale);
    if (error) throw error;
    console.log(`removed ${stale.length} thumbnail(s) no longer in the folder: ${stale.join(", ")}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  uploadThumbnails()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
