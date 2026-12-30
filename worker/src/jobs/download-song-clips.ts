// Downloads the resolved clip window for each pending song_clips row via
// yt-dlp (only the needed seconds, not the full video — see
// lib/ytdlp.ts), uploads the trimmed result to Supabase Storage, marks it
// downloaded. Requires the yt-dlp binary on PATH (see README setup).
//
// GitHub Actions tries first. When YouTube refuses its servers, the clips
// stay 'pending' and the operator's Mac fetches them over its home
// connection: scripts/com.videomaker.download-clips.plist runs this file
// hourly with --fallback, which only takes clips GitHub already tried.

import { mkdtemp, readFile, rm, statfs } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { downloadYoutubeSection } from "../lib/ytdlp.js";
import { supabase } from "../lib/supabase.js";

const MEDIA_BUCKET = "media";

// A failure gets this many total attempts (across separate pipeline
// runs, hours apart — see daily-pipeline.yml's 6h cadence, which already
// gives a real gap for something transient like a bot-detection block or
// expired cookies to get fixed) before it's given up on for good. Below
// the ceiling it goes back to 'pending' instead of 'failed', so
// download-song-clips.ts's own query (status='pending') naturally picks
// it back up next run — no separate retry queue needed. See
// run-daily-pipeline.ts's hasUnrecoverableClipFailure for what happens
// once a clip is genuinely 'failed': that ranking gets skipped rather
// than wedging the whole pipeline the way an un-retried failure used to.
//
// Being refused by YouTube says nothing about the clip itself, so it never
// makes a clip 'failed'; the attempt is still counted, which is what hands
// the clip to the Mac.
const MAX_DOWNLOAD_ATTEMPTS = 3;
const REFUSED = /not a bot|content isn.t available|cookies are no longer valid|HTTP Error (403|429)/i;
// On the Mac, "content isn't available" means the video really is gone.
// "fetch failed" is the Mac's own connection dropping during the upload.
const REFUSED_AT_HOME = /not a bot|HTTP Error (403|429)|fetch failed/i;
const REGION_BLOCKED = /not (made this video )?available in your country/i;
// Stop asking once YouTube has clearly refused this machine.
const MAX_REFUSALS_IN_A_ROW = 3;
const MIN_FREE_BYTES = 2 * 1024 ** 3;

export async function downloadSongClips(opts: { fallback?: boolean } = {}) {
  const { data: pending, error } = await supabase
    .from("song_clips")
    .select("id, youtube_video_id, start_seconds, end_seconds, download_attempts")
    .eq("status", "pending")
    .gte("download_attempts", opts.fallback ? 1 : 0)
    .order("created_at", { ascending: true });
  if (error) throw error;

  console.log(`${pending?.length ?? 0} song_clips pending download`);
  let refusals = 0;

  for (const clip of pending ?? []) {
    if (refusals >= MAX_REFUSALS_IN_A_ROW) {
      console.warn(`YouTube refused ${refusals} downloads in a row; leaving the rest for ${opts.fallback ? "the next try" : "the Mac"}`);
      const { error: handOffError } = await supabase
        .from("song_clips")
        .update({ download_attempts: 1 })
        .eq("status", "pending")
        .eq("download_attempts", 0);
      if (handOffError) throw handOffError;
      break;
    }
    const { bavail, bsize } = await statfs(tmpdir());
    if (bavail * bsize < MIN_FREE_BYTES) {
      console.warn("less than 2 GB of free disk space, not downloading");
      break;
    }
    const dir = await mkdtemp(join(tmpdir(), "song-clip-"));
    const outputPath = join(dir, "clip.mp4");

    try {
      await downloadYoutubeSection(clip.youtube_video_id, clip.start_seconds, clip.end_seconds, outputPath);

      const objectPath = `song-clips/${clip.id}.mp4`;
      const fileBuffer = await readFile(outputPath);
      const { error: uploadError } = await supabase.storage
        .from(MEDIA_BUCKET)
        .upload(objectPath, fileBuffer, { contentType: "video/mp4", upsert: true });
      if (uploadError) throw uploadError;

      const { error: updateError } = await supabase
        .from("song_clips")
        .update({ storage_path: objectPath, status: "downloaded" })
        .eq("id", clip.id);
      if (updateError) throw updateError;

      refusals = 0;
      console.log(`downloaded song_clip ${clip.id} -> ${objectPath}`);
    } catch (err) {
      // One bad download (age-restricted/removed video, transient
      // network error) shouldn't take down the rest of the batch. Stays
      // retryable ('pending') until MAX_DOWNLOAD_ATTEMPTS is actually
      // hit, rather than giving up after the very first failure.
      const attempts = (clip.download_attempts ?? 0) + 1;
      const message = err instanceof Error ? err.message : String(err);
      const refused = (opts.fallback ? REFUSED_AT_HOME : REFUSED).test(message);
      refusals = refused ? refusals + 1 : 0;
      const giveUp = REGION_BLOCKED.test(message) || (!refused && attempts >= MAX_DOWNLOAD_ATTEMPTS);
      console.error(
        `song_clip ${clip.id} failed (attempt ${attempts}/${MAX_DOWNLOAD_ATTEMPTS}${giveUp ? ", giving up" : ", will retry"}):`,
        message
      );
      await supabase
        .from("song_clips")
        .update({ status: giveUp ? "failed" : "pending", download_attempts: attempts })
        .eq("id", clip.id);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  downloadSongClips({ fallback: process.argv.includes("--fallback") })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
