// Runs hourly on the operator's Mac (scripts/com.videomaker.download-clips.plist):
// downloads the long-form song clips that YouTube refused to GitHub Actions,
// stores them in Supabase, then starts the long-form workflow so the waiting
// episode gets made and scheduled. See lib/longformSongs.ts.

import { execFileSync } from "node:child_process";
import { statfs } from "node:fs/promises";
import { tmpdir } from "node:os";
import { clearClipRequests, countFailure, fulfil, listClipRequests, type ClipRequest } from "../lib/longformSongs.js";

const REPO = "dasilvaandrei/videoMaker";
const MIN_FREE_BYTES = 2 * 1024 ** 3;
const MAX_ATTEMPTS = 3;
// YouTube refusing this connection, or the network being down: says nothing
// about the song, so it never counts against it.
const NOT_THE_SONG = /not a bot|HTTP Error (403|429)|fetch failed|resolve host|Failed to resolve|timed out|network|storage /i;

async function main() {
  const requests = await listClipRequests();
  console.log(`${requests.length} long-form song(s) requested`);
  const done = new Set<ClipRequest>();
  for (const r of requests) {
    const { bavail, bsize } = await statfs(tmpdir());
    if (bavail * bsize < MIN_FREE_BYTES) {
      console.warn("less than 2 GB of free disk space, not downloading");
      break;
    }
    try {
      await fulfil(r);
      done.add(r);
      console.log(`stored "${r.spec.title}" for ${r.slug}`);
    } catch (err) {
      const e = err as Error & { stderr?: string };
      const why = `${e.message} ${e.stderr ?? ""}`;
      console.error(`"${r.spec.title}" failed: ${why.slice(-400)}`);
      if (NOT_THE_SONG.test(why)) continue;
      if (await countFailure(r, why.slice(-300), MAX_ATTEMPTS)) done.add(r);
    }
  }
  // Start an episode only once all of its songs are settled. Requests are
  // cleared after the workflow has started, so a failure here is retried.
  for (const slug of new Set(requests.map((r) => r.slug))) {
    const mine = requests.filter((r) => r.slug === slug);
    if (!mine.every((r) => done.has(r))) continue;
    const rerun = mine.find((r) => r.rerun)?.rerun;
    const inputs = rerun ? ["-f", `slug=${slug}`, ...(rerun.publishAt ? ["-f", `publish_at=${rerun.publishAt}`] : [])] : [];
    execFileSync("gh", ["workflow", "run", "longform.yml", "--repo", REPO, "--ref", "main", ...inputs], { stdio: "inherit" });
    await clearClipRequests(mine);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
