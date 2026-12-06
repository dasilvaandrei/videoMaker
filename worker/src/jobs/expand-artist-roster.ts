// One-off (run by hand, not part of the daily pipeline): rebuilds
// artists.json from Spotify monthly listeners — every artist at or above
// MIN_MONTHLY_LISTENERS with an audience in TARGET_MARKETS, plus
// MUST_INCLUDE. Re-run every month or two so
// the roster follows who is popular now.
//
// The numbers come from kworb.net (see lib/kworb.ts). Each entry also
// stores the artist's Spotify id, which fetch-spotify-rankings.ts uses to
// look up their most-streamed songs.
//
// This replaced a Last.fm-based roster (tag charts filtered on all-time
// Last.fm listeners). That count favours artists who were big on Last.fm
// in the 2000s: Blue Swede and Ol' Dirty Bastard made the cut while
// current names like Rusowsky (40M monthly listeners) didn't.
//
// Existing entries keep their youtubeChannelId and hand-written bio.
// Needs SPOTIFY_CLIENT_ID/SECRET in .env (for MUST_INCLUDE lookups).

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import type { ArtistConfig } from "../config/artists.js";
import { getArtistIdsChartingIn, getArtistsByMonthlyListeners } from "../lib/kworb.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ARTISTS_JSON_PATH = path.join(__dirname, "../config/artists.json");

const MIN_MONTHLY_LISTENERS = 5_000_000;

// Only artists with an audience in the markets the channel targets: the
// US, Europe and Latin America. "Has an audience" = at least one song has
// charted in that country's Spotify weekly top 200. This keeps, say,
// Drake or BTS (they chart in the US) and drops artists whose 5M+
// listeners are almost all in India or Southeast Asia.
const TARGET_MARKETS = [
  // US
  "us",
  // Europe
  "gb", "ie", "de", "fr", "es", "it", "pt", "nl", "be", "lu", "ch", "at",
  "dk", "se", "no", "fi", "is", "pl", "cz", "sk", "hu", "ro", "bg", "gr",
  "ee", "lv", "lt", "cy", "mt",
  // Latin America
  "mx", "br", "ar", "cl", "co", "pe", "ec", "bo", "py", "uy", "ve", "cr",
  "pa", "gt", "hn", "sv", "ni", "do",
];

// Artists we want regardless of the cutoff (e.g. scene favourites just
// under it). Their Spotify ids come from Spotify's search API, since
// they aren't in kworb's listeners table.
const MUST_INCLUDE = ["2hollis", "it's murph", "Mau P", "Dom Dolla", "John Summit"];

// Non-artists that rank high on Spotify but can't make a ranking video:
// cast recordings, orchestras, record labels, kids' brands.
const EXCLUDED_NAME_PATTERN = /\b(cast|records|orchestra|symphony|philharmoni\w*)\b/i;
const EXCLUDED_NAMES = new Set(["disney", "pinkfong", "pineapple stormtv", "jipmusic global"]);

// Spotify's search still works for a Development Mode app (it just
// omits popularity data), which is all this needs: name -> id.
async function searchSpotifyArtistId(name: string): Promise<string> {
  const { SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET } = process.env;
  if (!SPOTIFY_CLIENT_ID || !SPOTIFY_CLIENT_SECRET) throw new Error("SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET must be set");
  const tokenRes = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(`${SPOTIFY_CLIENT_ID}:${SPOTIFY_CLIENT_SECRET}`).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!tokenRes.ok) throw new Error(`Spotify token request failed: ${tokenRes.status}`);
  const { access_token } = (await tokenRes.json()) as { access_token: string };

  const searchRes = await fetch(`https://api.spotify.com/v1/search?type=artist&limit=10&q=${encodeURIComponent(name)}`, {
    headers: { Authorization: `Bearer ${access_token}` },
  });
  if (!searchRes.ok) throw new Error(`Spotify search for ${JSON.stringify(name)} failed: ${searchRes.status}`);
  const body = (await searchRes.json()) as { artists: { items: { id: string; name: string }[] } };
  const match = body.artists.items.find((a) => a.name.toLowerCase() === name.toLowerCase());
  if (!match) throw new Error(`No Spotify artist named exactly ${JSON.stringify(name)}`);
  return match.id;
}

export async function expandArtistRoster() {
  const existing = JSON.parse(readFileSync(ARTISTS_JSON_PATH, "utf-8")) as ArtistConfig[];
  const existingByName = new Map(existing.map((a) => [a.name.toLowerCase(), a]));

  const inTargetMarkets = await getArtistIdsChartingIn(TARGET_MARKETS);
  const ranked = (await getArtistsByMonthlyListeners())
    .filter(
      (a) =>
        a.monthlyListeners >= MIN_MONTHLY_LISTENERS &&
        inTargetMarkets.has(a.spotifyId) &&
        !EXCLUDED_NAMES.has(a.name.toLowerCase()) &&
        !EXCLUDED_NAME_PATTERN.test(a.name)
    )
    .sort((a, b) => b.monthlyListeners - a.monthlyListeners)
    .map((a) => ({ name: a.name, spotifyId: a.spotifyId }));
  for (const name of MUST_INCLUDE) {
    if (!ranked.some((a) => a.name.toLowerCase() === name.toLowerCase())) {
      ranked.push({ name, spotifyId: await searchSpotifyArtistId(name) });
    }
  }

  const roster: ArtistConfig[] = ranked.map(({ name, spotifyId }) => {
    const previous = existingByName.get(name.toLowerCase());
    return previous ? { ...previous, spotifyId } : { name, spotifyId, youtubeChannelId: null };
  });
  writeFileSync(ARTISTS_JSON_PATH, JSON.stringify(roster, null, 2) + "\n");

  const kept = roster.filter((a) => existingByName.has(a.name.toLowerCase())).length;
  console.log(
    `Roster: ${existing.length} -> ${roster.length} artists ` +
      `(${kept} kept, ${roster.length - kept} new, ${existing.length - kept} dropped)`
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  expandArtistRoster()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
