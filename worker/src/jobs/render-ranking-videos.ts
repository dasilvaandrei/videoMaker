// Renders each queued ranking_video's 5-song countdown via
// RankingCountdown, uploads the result, marks it ready. Mirrors the old
// render-clips.ts's optimistic-lock and per-item try/catch pattern, just
// aggregating 5 song_clips into one output instead of rendering one clip
// per row.

import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { renderRankingCountdown, type AspectRatio } from "../remotion/render.js";
import { FOLLOW_POPUP_SECONDS } from "../remotion/RankingCountdown.js";
import { probeDurationSeconds, trimToMaxDuration } from "../lib/ffmpeg.js";
import { SPONSORS } from "../config/sponsors.js";
import { GAMEPLAY_LOOPS } from "../config/gameplayLoops.js";
import { supabase } from "../lib/supabase.js";
import { displaySongTitle } from "../lib/songTitle.js";

const MEDIA_BUCKET = "media";
const SIGNED_URL_TTL_SECONDS = 60 * 30;
// Every song_clips download is the same length (see
// resolve-song-clips.ts) regardless of rank, since one download is
// reused across every ranking a song appears in. These set how much of
// it each rank shows.
//
// Short on purpose (~34s total, was ~60s): every video stalled at the
// ~1.2k-view Shorts test batch, and a 60s countdown meant most viewers
// left before #1 — and the YouTube copy was trimmed to 59s, cutting #1
// itself short. #1 gets a little longer as the payoff.
const STANDARD_DISPLAY_SECONDS = 6;
const NUMBER_ONE_DISPLAY_SECONDS = 8;
// YouTube Shorts requires under 60s — rather than a second render
// pipeline, the master render gets ffmpeg-trimmed down to this ceiling
// for the YouTube-specific copy when it runs over. 59s, not 59.9s, for
// encode/rounding margin under the hard 60s cutoff.
const YOUTUBE_MAX_SECONDS = 59;
// Length of the original 25s gameplay loop — the shortest one that can be
// in Storage. Only used if ffprobe can't read the chosen loop's length, so
// RankingCountdown loops it early rather than running past its end.
const FALLBACK_GAMEPLAY_LOOP_SECONDS = 25;

// Picks one of the GTA gameplay windows at random. Falls back to the first
// path (the original loop, always present) if the pick hasn't been
// uploaded yet — see config/gameplayLoops.ts.
async function signGameplayLoop(): Promise<string> {
  const pick = GAMEPLAY_LOOPS[Math.floor(Math.random() * GAMEPLAY_LOOPS.length)].path;
  for (const path of [pick, GAMEPLAY_LOOPS[0].path]) {
    const { data, error } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
    if (!error) return data.signedUrl;
    console.warn(`gameplay loop ${path} unavailable: ${error.message}`);
  }
  throw new Error("no GTA gameplay loop available in Storage — run resolve-bg-loops");
}

const SOURCE_BADGE: Record<string, string> = {
  spotify: "MOST STREAMED",
  youtube: "MOST VIEWED",
  personal: "MY PICKS",
};

// Kept in sync with generate-ranking-render-metadata.ts's caption text —
// automated rankings only see songs primarily credited to the artist, so
// a feature/collab hit (credited to a producer/other artist) never
// appears even if it's their biggest song. See that file for the full
// rationale.
const FEATURE_DISCLAIMER = "Primary artist credit only";

interface QueuedVideo {
  id: string;
  ranking_id: string;
  aspect_ratio: AspectRatio;
  sponsor_name: string | null;
}


interface ClipJoin {
  storage_path: string | null;
  start_seconds: number;
  end_seconds: number;
}

interface SongJoin {
  title: string;
  song_clips: ClipJoin | ClipJoin[] | null;
}

interface RankingItemRow {
  rank: number;
  metric_label: string | null;
  note: string | null;
  songs: SongJoin | SongJoin[] | null;
}

interface RankingRow {
  source: string;
  intro_script: string | null;
  intro_on_screen_text: string | null;
  artists: { name: string } | { name: string }[] | null;
}

function oneOf<T>(value: T | T[] | null): T | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

// The render pipeline now runs fully unattended (see run-daily-pipeline.ts)
// — nobody's watching to manually retry a one-off network hiccup fetching
// a signed Storage URL through Remotion's local proxy (hit this for real
// once already). One retry after a short pause covers that without
// masking a genuinely broken render (which will just fail again).
async function withRetry<T>(fn: () => Promise<T>, attempts = 2): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) {
        console.warn(`attempt ${i + 1}/${attempts} failed, retrying:`, err instanceof Error ? err.message : err);
        await new Promise((resolve) => setTimeout(resolve, 5000));
      }
    }
  }
  throw lastErr;
}

// #1's title shows as "???" so viewers comment their guess; the answer
// goes in the next video's description (publish-post.ts).
const MYSTERY_NUMBER_ONE = true;

// One video is published per run, so rendering a whole backlog at once
// would only fill Supabase storage. The rest stay 'queued' for later runs.
const MAX_RENDERS_PER_RUN = 2;

export async function renderRankingVideos() {
  const { data: videos, error } = await supabase
    .from("ranking_videos")
    .select("id, ranking_id, aspect_ratio, sponsor_name")
    .eq("render_status", "queued")
    .order("created_at", { ascending: true })
    .limit(MAX_RENDERS_PER_RUN)
    .returns<QueuedVideo[]>();
  if (error) throw error;

  console.log(`${videos?.length ?? 0} ranking_videos queued`);

  for (const video of videos ?? []) {
    // Optimistic lock: only proceed if still queued (guards against a
    // second concurrent worker process picking up the same row).
    await supabase
      .from("ranking_videos")
      .update({ render_status: "rendering" })
      .eq("id", video.id)
      .eq("render_status", "queued");

    const dir = await mkdtemp(join(tmpdir(), "ranking-render-"));
    const outputPath = join(dir, "output.mp4");

    try {
      const { data: ranking, error: rankingError } = await supabase
        .from("rankings")
        .select(
          "source, intro_script, intro_on_screen_text, artists(name)"
        )
        .eq("id", video.ranking_id)
        .single<RankingRow>();
      if (rankingError) throw rankingError;

      // GTA gameplay for the bottom half of the whole video.
      const gameplayLoopSrc = await signGameplayLoop();
      const gameplayLoopSeconds = (await probeDurationSeconds(gameplayLoopSrc)) ?? FALLBACK_GAMEPLAY_LOOP_SECONDS;

      // Sponsor segment (see config/sponsors.ts) — video.sponsor_name was
      // decided back in generate-ranking-render-metadata.ts (has to match
      // whatever the caption's disclosure/affiliate link already say), so
      // this just looks up and signs that sponsor's assets, it doesn't
      // pick one. A different, separately-random bg-loop pick than the
      // intro's, purely for visual variety between the two segments.
      const sponsor = video.sponsor_name ? SPONSORS.find((s) => s.name === video.sponsor_name) ?? null : null;
      let sponsorVoSignedUrl: string | null = null;
      let sponsorAssetSignedUrls: string[] = [];
      let sponsorBgLoopSignedUrl: string | null = null;
      if (sponsor?.voStoragePath && sponsor.assetStoragePaths.length > 0) {
        const { data: voSigned, error: voSignError } = await supabase.storage
          .from(MEDIA_BUCKET)
          .createSignedUrl(sponsor.voStoragePath, SIGNED_URL_TTL_SECONDS);
        if (voSignError) throw voSignError;
        sponsorVoSignedUrl = voSigned.signedUrl;

        sponsorAssetSignedUrls = await Promise.all(
          sponsor.assetStoragePaths.map(async (assetPath) => {
            const { data: assetSigned, error: assetSignError } = await supabase.storage
              .from(MEDIA_BUCKET)
              .createSignedUrl(assetPath, SIGNED_URL_TTL_SECONDS);
            if (assetSignError) throw assetSignError;
            return assetSigned.signedUrl;
          })
        );

        sponsorBgLoopSignedUrl = await signGameplayLoop();
      }

      const { data: items, error: itemsError } = await supabase
        .from("ranking_items")
        .select("rank, metric_label, note, songs(title, song_clips(storage_path, start_seconds, end_seconds))")
        .eq("ranking_id", video.ranking_id)
        .order("rank", { ascending: false }) // play 5 -> 1
        .returns<RankingItemRow[]>();
      if (itemsError) throw itemsError;
      if (!items || items.length < 5) {
        throw new Error(`ranking ${video.ranking_id} has ${items?.length ?? 0} items, need 5`);
      }

      const artist = oneOf(ranking.artists);
      const artistName = artist?.name ?? "";

      const segments = await Promise.all(
        items.map(async (item) => {
          const song = oneOf(item.songs);
          const clip = song ? oneOf(song.song_clips) : null;
          if (!clip?.storage_path) throw new Error(`rank ${item.rank} song has no downloaded clip`);

          const { data: signed, error: signError } = await supabase.storage
            .from(MEDIA_BUCKET)
            .createSignedUrl(clip.storage_path, SIGNED_URL_TTL_SECONDS);
          if (signError) throw signError;

          const fullClipDuration = clip.end_seconds - clip.start_seconds;
          // Rank 2 gets a bit more than the standard length too — that
          // extra stretch is what the follow-popup overlays on top of
          // (see RankingCountdown.tsx), so the popup has real audio
          // playing under it instead of cutting to silence.
          //
          // Rank 3 used to shrink to make room for the sponsor segment's
          // own length, but that's no longer needed — it's back to the
          // same standard length as ranks 2/4. The sponsor segment now
          // adds its length on top of the total instead of being offset
          // by a shorter rank 3, by explicit choice over cutting a song
          // short to make room for an ad.
          const targetSeconds =
            item.rank === 1
              ? NUMBER_ONE_DISPLAY_SECONDS
              : item.rank === 2
                  ? STANDARD_DISPLAY_SECONDS + FOLLOW_POPUP_SECONDS
                  : STANDARD_DISPLAY_SECONDS;
          const durationInSeconds = Math.max(0, Math.min(fullClipDuration, targetSeconds));

          // Old Last.fm rankings keep their playcount off-screen: it only
          // counted Last.fm's own small user base, so it read as absurdly
          // low for a genuine hit. Spotify streams and YouTube views are
          // real totals and are shown.
          const metricLabel = ranking.source === "lastfm" ? null : item.metric_label ?? item.note ?? null;

          return {
            videoSrc: signed.signedUrl,
            rank: item.rank,
            // YouTube-sourced titles carry "Artist - ... (Official Video)"
            // noise that wastes the big on-screen letters.
            songTitle: displaySongTitle(song?.title ?? "", artistName),
            metricLabel,
            durationInSeconds,
          };
        })
      );

      await withRetry(() =>
        renderRankingCountdown(
          video.aspect_ratio,
          {
            artistName,
            sourceBadge: SOURCE_BADGE[ranking.source] ?? ranking.source.toUpperCase(),
            // null, not undefined — Remotion's inputProps get JSON-serialized
            // to reach the render process, and `undefined` fields are
            // dropped in that process, which makes the key look "missing"
            // rather than explicitly empty. Remotion then silently fills
            // missing keys back in from the Composition's defaultProps
            // (Root.tsx), which is exactly how a stale placeholder
            // disclaimer leaked onto a real personal-ranking video once
            // already. null survives JSON and reads as falsy in the
            // Header's {disclaimer && ...} check, so it actually suppresses.
            disclaimer: ranking.source === "personal" ? null : FEATURE_DISCLAIMER,
            introText: ranking.intro_on_screen_text,
            gameplayLoopSrc,
            gameplayLoopSeconds,
            sponsorName: sponsorVoSignedUrl ? sponsor?.name ?? null : null,
            sponsorAffiliateUrl: sponsor?.affiliateUrl ?? null,
            sponsorVoSrc: sponsorVoSignedUrl,
            sponsorVoDurationSeconds: sponsor?.voDurationSeconds ?? null,
            sponsorAssetUrls: sponsorAssetSignedUrls,
            sponsorAssetType: sponsor?.assetType ?? null,
            sponsorBgLoopSrc: sponsorBgLoopSignedUrl,
            segments,
            mysteryNumberOne: MYSTERY_NUMBER_ONE,
          },
          outputPath
        )
      );

      const objectPath = `renders/${video.id}.mp4`;
      const fileBuffer = await readFile(outputPath);
      const { error: uploadError } = await supabase.storage
        .from(MEDIA_BUCKET)
        .upload(objectPath, fileBuffer, { contentType: "video/mp4", upsert: true });
      if (uploadError) throw uploadError;

      // The master render now targets just-above-60s (see
      // STANDARD_DISPLAY_SECONDS's derivation), which still runs over
      // YouTube Shorts' <60s limit by design — rather than a second
      // render pipeline, ffmpeg-trim a YouTube-specific copy off the
      // same master when that happens (now just a small trim, not
      // several seconds). null (not a duplicate upload) when the master
      // already fits, which publish-post.ts's storage_path fallback
      // handles.
      let youtubeObjectPath: string | null = null;
      const masterDurationSeconds = await probeDurationSeconds(outputPath);
      if (masterDurationSeconds != null && masterDurationSeconds > YOUTUBE_MAX_SECONDS) {
        const trimmedPath = join(dir, "output-youtube.mp4");
        await trimToMaxDuration(outputPath, trimmedPath, YOUTUBE_MAX_SECONDS);
        youtubeObjectPath = `renders/${video.id}-youtube.mp4`;
        const trimmedBuffer = await readFile(trimmedPath);
        const { error: youtubeUploadError } = await supabase.storage
          .from(MEDIA_BUCKET)
          .upload(youtubeObjectPath, trimmedBuffer, { contentType: "video/mp4", upsert: true });
        if (youtubeUploadError) throw youtubeUploadError;
      }

      const { error: readyError } = await supabase
        .from("ranking_videos")
        .update({
          storage_path: objectPath,
          youtube_storage_path: youtubeObjectPath,
          render_status: "ready",
          mystery_number_one: MYSTERY_NUMBER_ONE,
        })
        .eq("id", video.id);
      if (readyError) throw readyError;

      console.log(`rendered ${video.id} -> ${objectPath}`);
    } catch (err) {
      // One bad render should never take down the rest of the batch.
      console.error(`render ${video.id} failed:`, err instanceof Error ? err.message : err);
      await supabase.from("ranking_videos").update({ render_status: "failed" }).eq("id", video.id);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  renderRankingVideos()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
