// Checks queue.json scripts: nothing may give the artist away before the
// reveal. Plain JS so the cloud session can run it with nothing installed.
//   node worker/roblox/check.mjs            # every entry not made yet
//   node worker/roblox/check.mjs bruno-mars

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const words = (s) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").match(/[\p{L}\p{N}]+/gu) ?? [];

/** Problems with an entry's script or title (empty when it's fine). */
export function checkScript(entry) {
  const errors = [];
  const at = entry.script.indexOf("Congratulations");
  if (at < 0) return ["script has no \"Congratulations\""];
  if (!entry.secret?.length) errors.push('"secret" is missing: list the hometown and real/stage names');
  // captions show the display spelling, so check those too
  const before = entry.script.slice(0, at);
  const shown = before.split(/\s+/).map((w) => entry.display?.[w] ?? w).join(" ");
  const texts = [before, shown].map((t) => ` ${words(t).join(" ")} `);
  const names = words(entry.artist).filter((w) => w.length > 2 && !["the", "lil", "lady", "cat"].includes(w));
  const secrets = new Set([entry.artist, ...names, ...(entry.secret ?? [])]);
  for (const s of secrets) {
    if (texts.some((t) => t.includes(` ${words(s).join(" ")} `))) errors.push(`says "${s}" before the reveal`);
  }
  // people see the title while they watch
  const title = ` ${words(entry.upload.title).join(" ")} `;
  for (const s of secrets) if (title.includes(` ${words(s).join(" ")} `)) errors.push(`title gives away "${s}"`);
  const thumb = entry.upload.thumbnail;
  if (!thumb?.hook) errors.push("upload.thumbnail.hook is missing");
  else for (const s of secrets) if (` ${words(thumb.hook).join(" ")} `.includes(` ${words(s).join(" ")} `)) errors.push(`thumbnail gives away "${s}"`);
  return errors;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const only = process.argv[2];
  let bad = 0;
  for (const e of JSON.parse(readFileSync(path.join(dir, "queue.json"), "utf8")).entries) {
    if (only ? e.slug !== only : existsSync(path.join(dir, "made", `${e.slug}.json`))) continue;
    const errors = checkScript(e);
    if (errors.length) bad++;
    console.log(`${errors.length ? "BAD" : "ok "} ${e.slug}${errors.map((x) => `\n    ${x}`).join("")}`);
  }
  if (bad) process.exit(1);
}
