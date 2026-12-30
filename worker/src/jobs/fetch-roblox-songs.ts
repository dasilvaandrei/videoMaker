// Runs hourly on the operator's Mac (scripts/com.videomaker.download-clips.plist):
// downloads the Roblox Short songs that YouTube refused to GitHub Actions,
// stores them in Supabase, then starts the roblox-short workflow so the
// waiting Shorts get made and published. See lib/robloxSongs.ts.

import { execFileSync } from "node:child_process";
import { statfs } from "node:fs/promises";
import { tmpdir } from "node:os";
import { clearRequests, downloadAndStore, isStored, listRequests, type SongSection } from "../lib/robloxSongs.js";

const REPO = "dasilvaandrei/videoMaker";
const MIN_FREE_BYTES = 2 * 1024 ** 3;

async function main() {
  const requests = await listRequests();
  console.log(`${requests.length} Roblox song(s) requested`);
  const ready: SongSection[] = [];
  for (const s of requests) {
    const { bavail, bsize } = await statfs(tmpdir());
    if (bavail * bsize < MIN_FREE_BYTES) {
      console.warn("less than 2 GB of free disk space, not downloading");
      break;
    }
    try {
      if (!(await isStored(s))) await downloadAndStore(s);
      ready.push(s);
      console.log(`stored ${s.youtubeId}`);
    } catch (err) {
      console.error(`${s.youtubeId} failed, will retry next hour: ${(err as Error).message.slice(0, 400)}`);
    }
  }
  if (ready.length === 0) return;
  // Requests are cleared only once the workflow has started, so a failure
  // here is retried next hour.
  execFileSync("gh", ["workflow", "run", "roblox-short.yml", "--repo", REPO, "--ref", "main"], { stdio: "inherit" });
  await clearRequests(ready);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
