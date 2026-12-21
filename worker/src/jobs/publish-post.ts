// Publishes approved/edited ranking_videos to YouTube — the only platform
// with working publish credentials right now (TikTok/Instagram accounts
// are still being warmed up, see memory: publishing_accounts_status).
//
// Three invocation modes:
//   npm run publish-post                      -> publishes every eligible video
//   npm run publish-post -- <ranking_video_id> -> publishes just one, by id
//   npm run publish-post -- --limit N          -> publishes the oldest N eligible
//                                                  videos (no per-render virality
//                                                  score for countdown videos —
//                                                  see below)
// --limit is what the scheduled GitHub Actions workflow uses (one run per
// scheduled post), kept at 1 post/day while the channel identity is
// mid-pivot.
//
// privacyStatus defaults to "private" — YouTube has historically
// restricted uploads from unaudited API projects to private regardless of
// what's requested, independent of the OAuth Testing/verification status
// handled in youtube-oauth-bootstrap.ts. The scheduled workflow overrides
// this to "public" via YOUTUBE_UPLOAD_PRIVACY_STATUS — confirmed working
// against this account's real upload response (see actualPrivacyStatus
// logged below) before wiring that up, not assumed.

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setYoutubeThumbnail, uploadYoutubeVideo, waitForProcessing } from "../lib/youtube.js";
import { extractLastFrame } from "../lib/ffmpeg.js";
import { THUMBNAIL_FOLDER } from "./upload-thumbnails.js";
import { supabase } from "../lib/supabase.js";
import { displaySongTitle } from "../lib/songTitle.js";

const MEDIA_BUCKET = "media";
const SIGNED_URL_TTL_SECONDS = 60 * 10;
const CATEGORY_ID = "10"; // Music
const PRIVACY_STATUS =
  (process.env.YOUTUBE_UPLOAD_PRIVACY_STATUS as "private" | "unlisted" | "public" | undefined) ?? "private";

interface EligibleVideo {
  id: string;
  storage_path: string | null;
  // Set by render-ranking-videos.ts only when the TikTok-length master
  // (61-65s, past YouTube Shorts' <60s limit) needed trimming — null
  // means the master already fit, so storage_path itself is used below.
  youtube_storage_path: string | null;
  title: string | null;
  caption: string | null;
  hashtags: string[] | null;
  created_at: string;
  mystery_number_one: boolean;
}

function oneOf<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

interface LastPostRow {
  ranking_videos:
    | { mystery_number_one: boolean; ranking_id: string }
    | { mystery_number_one: boolean; ranking_id: string }[]
    | null;
}

interface NumberOneRow {
  songs: { title: string } | { title: string }[] | null;
  rankings: { artists: { name: string } | { name: string }[] | null } | { artists: { name: string } | { name: string }[] | null }[] | null;
}

// Videos rendered with #1 hidden as "???" promise the answer in the next
// video's description. Returns that answer line when the most recently
// published YouTube video was one of those, otherwise null.
async function previousNumberOneReveal(accountId: string): Promise<string | null> {
  const { data: lastPost, error } = await supabase
    .from("posts")
    .select("ranking_videos(mystery_number_one, ranking_id)")
    .eq("platform_account_id", accountId)
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(1)
    .maybeSingle<LastPostRow>();
  if (error) throw error;
  const lastVideo = oneOf(lastPost?.ranking_videos);
  if (!lastVideo?.mystery_number_one) return null;

  const { data: item, error: itemError } = await supabase
    .from("ranking_items")
    .select("songs(title), rankings(artists(name))")
    .eq("ranking_id", lastVideo.ranking_id)
    .eq("rank", 1)
    .maybeSingle<NumberOneRow>();
  if (itemError) throw itemError;
  const title = oneOf(item?.songs)?.title;
  const artistName = oneOf(oneOf(item?.rankings)?.artists)?.name ?? "";
  if (!title) return null;
  return `✅ Last video's #1 was "${displaySongTitle(title, artistName)}" by ${artistName}. Did you guess it?`;
}

// Custom thumbnail: one of the images in Storage thumbnails/ (synced from
// the repo's thumbnails/ folder by upload-thumbnails.ts), picked at random;
// falls back to the video's last frame if there are none. Waits for
// processing first, since a thumbnail set earlier may not stick on a
// Short. A failure here only warns — the video itself is already up.
async function pickThumbnail(videoBuffer: Buffer, dir: string): Promise<Buffer> {
  const { data: files, error } = await supabase.storage.from(MEDIA_BUCKET).list(THUMBNAIL_FOLDER, { limit: 1000 });
  const images = (files ?? []).filter((f) => /\.jpe?g$/i.test(f.name));
  if (!error && images.length > 0) {
    const pick = images[Math.floor(Math.random() * images.length)];
    const { data, error: downloadError } = await supabase.storage
      .from(MEDIA_BUCKET)
      .download(`${THUMBNAIL_FOLDER}/${pick.name}`);
    if (!downloadError && data) {
      console.log(`thumbnail: ${pick.name}`);
      return Buffer.from(await data.arrayBuffer());
    }
  }
  console.warn("no thumbnail images available — using the video's last frame");
  const videoPath = join(dir, "video.mp4");
  const framePath = join(dir, "frame.jpg");
  await writeFile(videoPath, videoBuffer);
  await extractLastFrame(videoPath, framePath);
  return readFile(framePath);
}

async function addThumbnail(videoId: string, videoBuffer: Buffer): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "thumb-"));
  try {
    const image = await pickThumbnail(videoBuffer, dir);
    if (!(await waitForProcessing(videoId))) console.warn(`${videoId} still processing after 5 min — setting thumbnail anyway`);
    await setYoutubeThumbnail(videoId, image);
    console.log(`set custom thumbnail on ${videoId}`);
  } catch (err) {
    console.log(`::warning::Couldn't set thumbnail on ${videoId}: ${err instanceof Error ? err.message : err}`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const GUESS_PROMPT = "🤔 Comment your guess for #1! The answer is in the next video's description.";

export interface PublishOptions {
  onlyRankingVideoId?: string;
  limit?: number;
}

// Returns the number of videos actually published — run-daily-pipeline.ts
// uses this to fail loudly (instead of silently completing) on a day
// where nothing gets published, so a broken step upstream (a source API
// change, every clip download failing, etc.) surfaces as a failed
// GitHub Actions run rather than going unnoticed indefinitely.
export async function publishApprovedClips(options: PublishOptions = {}): Promise<number> {
  const { onlyRankingVideoId, limit } = options;

  const { data: platformRow, error: platformError } = await supabase
    .from("platforms")
    .select("id")
    .eq("name", "youtube")
    .single();
  if (platformError) throw platformError;

  // We own the channel outright now (no clip-reward partners to route
  // between) — there's exactly one youtube platform_account.
  const { data: account, error: accountError } = await supabase
    .from("platform_accounts")
    .select("id")
    .eq("platform_id", platformRow.id)
    .single();
  if (accountError) throw accountError;

  // Only videos that still have a file are candidates — posted ones get
  // their storage cleared (cleanup-published-storage.ts), so this stays a
  // handful of rows, and the approval/posted lookups below are scoped to
  // just those ids. Unscoped "all rows" reads here would hit PostgREST's
  // 1000-row cap once enough videos piled up and silently stop publishing
  // the newest ones.
  const { data: videos, error: videosError } = await supabase
    .from("ranking_videos")
    .select("id, storage_path, youtube_storage_path, title, caption, hashtags, created_at, mystery_number_one")
    .eq("render_status", "ready")
    .not("storage_path", "is", null)
    .order("created_at", { ascending: true })
    .returns<EligibleVideo[]>();
  if (videosError) throw videosError;
  const candidateIds = (videos ?? []).map((v) => v.id);

  const { data: decisions, error: decisionsError } = await supabase
    .from("review_decisions")
    .select("ranking_video_id")
    .in("decision", ["approved", "edited"])
    .in("ranking_video_id", candidateIds);
  if (decisionsError) throw decisionsError;
  const approvedIds = new Set((decisions ?? []).map((d) => d.ranking_video_id as string));

  // Only 'published' counts as done — a 'failed' row (from a previous
  // attempt) should be retried, not permanently skipped.
  const { data: existingPosts, error: postsError } = await supabase
    .from("posts")
    .select("ranking_video_id")
    .eq("platform_account_id", account.id)
    .eq("status", "published")
    .in("ranking_video_id", candidateIds);
  if (postsError) throw postsError;
  const postedIds = new Set((existingPosts ?? []).map((p) => p.ranking_video_id as string));

  let eligible = (videos ?? []).filter((v) => approvedIds.has(v.id) && !postedIds.has(v.id));

  if (onlyRankingVideoId) {
    eligible = eligible.filter((v) => v.id === onlyRankingVideoId);
    if (eligible.length === 0) {
      throw new Error(
        `ranking_video ${onlyRankingVideoId} isn't eligible — not approved/edited yet, already published, or not render_status='ready'`
      );
    }
  } else if (limit != null) {
    eligible = eligible.slice(0, limit);
  }

  console.log(`${eligible.length} ranking video(s) eligible for YouTube publish (privacyStatus=${PRIVACY_STATUS})`);

  let publishedCount = 0;
  for (const video of eligible) {
    const { data: post, error: insertError } = await supabase
      .from("posts")
      .insert({
        ranking_video_id: video.id,
        platform_account_id: account.id,
        caption: video.caption,
        hashtags: video.hashtags ?? [],
        status: "publishing",
      })
      .select("id")
      .single();
    if (insertError) throw insertError;

    try {
      // Prefer the YouTube-trimmed cut (under Shorts' 60s limit) when
      // one exists — see render-ranking-videos.ts. Falls back to the
      // TikTok-length master for a video that already fit under 60s
      // without trimming.
      const { data: signed, error: signError } = await supabase.storage
        .from(MEDIA_BUCKET)
        .createSignedUrl(video.youtube_storage_path ?? video.storage_path!, SIGNED_URL_TTL_SECONDS);
      if (signError) throw signError;

      const videoRes = await fetch(signed.signedUrl);
      if (!videoRes.ok) throw new Error(`failed to fetch rendered video: ${videoRes.status}`);
      const videoBuffer = Buffer.from(await videoRes.arrayBuffer());

      // Answer to the last video's hidden #1 goes first, where it shows
      // without expanding the description, then this video's own ask.
      const reveal = await previousNumberOneReveal(account.id);
      const description = [
        reveal,
        video.mystery_number_one ? GUESS_PROMPT : null,
        video.caption,
        (video.hashtags ?? []).map((h) => `#${h.replace(/^#/, "")}`).join(" "),
      ]
        .filter(Boolean)
        .join("\n\n");

      const { videoId, actualPrivacyStatus } = await uploadYoutubeVideo(videoBuffer, {
        title: video.title ?? "Top 5 Songs",
        description,
        tags: ["shorts", "musicranking", "topsongs", ...(video.hashtags ?? [])],
        categoryId: CATEGORY_ID,
        privacyStatus: PRIVACY_STATUS,
      });

      const { error: updateError } = await supabase
        .from("posts")
        .update({
          status: "published",
          external_post_id: videoId,
          published_at: new Date().toISOString(),
        })
        .eq("id", post.id);
      if (updateError) throw updateError;

      publishedCount++;
      await addThumbnail(videoId, videoBuffer);
      console.log(
        `published ${video.id} -> https://youtube.com/watch?v=${videoId} (actual privacyStatus=${actualPrivacyStatus})`
      );
      if (actualPrivacyStatus !== PRIVACY_STATUS) {
        console.warn(
          `requested privacyStatus=${PRIVACY_STATUS} but YouTube saved it as ${actualPrivacyStatus} — likely the unaudited-API-project restriction, not a bug here`
        );
      }
    } catch (err) {
      // One bad upload (quota, transient network error) shouldn't take
      // down the rest of the batch — mirrors render-ranking-videos.ts.
      console.error(`publish ${video.id} failed:`, err instanceof Error ? err.message : err);
      await supabase
        .from("posts")
        .update({ status: "failed", error_message: err instanceof Error ? err.message : String(err) })
        .eq("id", post.id);
    }
  }
  return publishedCount;
}

function parseArgs(argv: string[]): PublishOptions {
  if (argv[0] === "--limit") {
    const limit = Number(argv[1]);
    if (!Number.isFinite(limit) || limit <= 0) {
      throw new Error(`--limit requires a positive number, got ${JSON.stringify(argv[1])}`);
    }
    return { limit };
  }
  if (argv[0]) {
    return { onlyRankingVideoId: argv[0] };
  }
  return {};
}

if (import.meta.url === `file://${process.argv[1]}`) {
  publishApprovedClips(parseArgs(process.argv.slice(2)))
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
