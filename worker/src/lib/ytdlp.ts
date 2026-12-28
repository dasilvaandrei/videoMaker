// Wraps the yt-dlp binary (must be installed separately — see README) to
// pull only the seconds we need out of an official YouTube video, via
// --download-sections, instead of downloading the full multi-minute
// video just to trim it locally afterward.

import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/** yt-dlp cookie flags from YOUTUBE_COOKIES_PATH / YTDLP_COOKIES_FROM_BROWSER (see below). */
export function cookieArgs(): string[] {
  const cookiesPath = process.env.YOUTUBE_COOKIES_PATH;
  const cookiesBrowser = process.env.YTDLP_COOKIES_FROM_BROWSER;
  return cookiesPath ? ["--cookies", cookiesPath] : cookiesBrowser ? ["--cookies-from-browser", cookiesBrowser] : [];
}

// YouTube sometimes refuses one player client from a datacenter IP
// ("No player URL available", the bot check) while another still works:
// the 2026-12-28 long-form run lost every clip that way, three hours after
// the ranking run downloaded fine with the default client. So on failure
// retry with other clients, then without cookies, before giving up.
const FALLBACKS: { client?: string; cookies: boolean }[] = [
  { cookies: true },
  { client: "tv,web_safari", cookies: true },
  { client: "mweb", cookies: true },
  { cookies: false },
  { client: "tv,web_embedded", cookies: false },
];

/**
 * Runs yt-dlp with `args` (URL included), retrying with the fallbacks above.
 * Resolves with stdout; if every attempt fails, rejects with the FIRST error
 * so callers that classify errors (bot check, unavailable) see the same
 * message as before.
 */
export async function ytdlpWithFallback(args: string[], maxBuffer = 1024 * 1024 * 256): Promise<string> {
  const haveCookies = cookieArgs().length > 0;
  let first: unknown;
  for (const [i, f] of FALLBACKS.entries()) {
    // Without cookies configured, a "no cookies" attempt repeats an earlier one.
    if (!f.cookies && !haveCookies) continue;
    const extra = [...(f.cookies ? cookieArgs() : []), ...(f.client ? ["--extractor-args", `youtube:player_client=${f.client}`] : [])];
    try {
      const { stdout } = await execFileAsync("yt-dlp", [...extra, ...args], { maxBuffer });
      if (i > 0) console.log(`yt-dlp: worked with fallback ${f.client ?? "default client"}${f.cookies ? "" : ", no cookies"}`);
      return stdout;
    } catch (e) {
      first ??= e;
      const stderr = String((e as { stderr?: string }).stderr ?? (e as Error).message ?? "");
      const why = stderr.split("\n").filter((l) => /ERROR|error:/i.test(l)).pop() ?? stderr.trim().split("\n").pop();
      console.warn(`yt-dlp: ${f.client ?? "default client"}${f.cookies ? "" : ", no cookies"} failed: ${why?.slice(0, 300)}`);
    }
  }
  throw first;
}

export async function downloadYoutubeSection(
  youtubeVideoId: string,
  startSeconds: number,
  endSeconds: number,
  outputPath: string
): Promise<void> {
  const url = `https://www.youtube.com/watch?v=${youtubeVideoId}`;

  // Datacenter IPs (every GitHub Actions runner included) get much
  // heavier bot-detection scoring from YouTube than a home connection —
  // this is what actually broke the real Calvin Harris run (all 5 clips
  // failed with "Sign in to confirm you're not a bot"), not anything
  // specific to that artist. Cookies from a real logged-in browser
  // session substantially reduce (not eliminate) that flagging.
  // Cookies (YOUTUBE_COOKIES_PATH) are added by ytdlpWithFallback via
  // cookieArgs(). YOUTUBE_COOKIES_PATH is optional — omit it for local dev, where the
  // home IP mostly doesn't need this.
  // Local runs only: borrow a logged-in browser's cookies instead (e.g.
  // YTDLP_COOKIES_FROM_BROWSER=chrome) — the home IP gets the bot check too now.

  await ytdlpWithFallback(
    [
      "--no-playlist",
      "--download-sections",
      `*${startSeconds}-${endSeconds}`,
      // Without this, the cut can only land on a keyframe boundary
      // (imprecise, and can spill a second or two either side) — this
      // re-encodes just the cut point so start/end land exactly where
      // requested.
      "--force-keyframes-at-cuts",
      "-f",
      "bv*[height<=1080]+ba/b[height<=1080]",
      "--merge-output-format",
      "mp4",
      "-o",
      outputPath,
      url,
    ],
    1024 * 1024 * 64
  );
}
