// Spotify numbers scraped from kworb.net, which publishes daily-updated
// Spotify stats as static HTML. Spotify's own Web API exposes none of
// this to a Development Mode app — no monthly listeners, popularity,
// follower counts or top tracks (confirmed against a live app,
// 2026-11-15) — so kworb is the only free source.

const USER_AGENT = "Mozilla/5.0";

const LISTENERS_PAGES = [
  "https://kworb.net/spotify/listeners.html",
  "https://kworb.net/spotify/listeners2.html",
  "https://kworb.net/spotify/listeners3.html",
  "https://kworb.net/spotify/listeners4.html",
];

export interface KworbArtist {
  name: string;
  spotifyId: string;
  monthlyListeners: number;
}

export interface KworbSong {
  title: string;
  streams: number;
  // false when kworb marks the row with "*": a feature, or a duet where
  // another artist is listed first.
  isPrimaryArtist: boolean;
}

export function decodeEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

async function fetchPage(url: string): Promise<string | null> {
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return res.text();
}

// The top ~10,000 artists by Spotify monthly listeners.
export async function getArtistsByMonthlyListeners(): Promise<KworbArtist[]> {
  const artists: KworbArtist[] = [];
  const rowPattern = /<a href="artist\/([A-Za-z0-9]+)_songs\.html">([^<]+)<\/a><\/div><\/td><td>([\d,]+)<\/td>/g;
  for (const url of LISTENERS_PAGES) {
    const html = await fetchPage(url);
    if (html === null) throw new Error(`${url} returned 404`);
    let pageRows = 0;
    for (const [, spotifyId, name, count] of html.matchAll(rowPattern)) {
      artists.push({ name: decodeEntities(name), spotifyId, monthlyListeners: Number(count.replace(/,/g, "")) });
      pageRows++;
    }
    // A layout change would otherwise silently shrink the roster.
    if (pageRows < 1000) throw new Error(`${url}: parsed only ${pageRows} rows — has kworb's table format changed?`);
  }
  return artists;
}

// Every song kworb tracks for the artist, with all-time Spotify streams,
// most-streamed first. Empty when kworb has no page for the artist (it
// only covers artists above a popularity floor).
export async function getArtistSongs(spotifyId: string): Promise<KworbSong[]> {
  const html = await fetchPage(`https://kworb.net/spotify/artist/${spotifyId}_songs.html`);
  if (html === null) return [];
  const rowPattern =
    /<tr><td class="text"><div>(\* )?<a href="https:\/\/open\.spotify\.com\/track\/[^"]+"[^>]*>([^<]+)<\/a><\/div><\/td><td>([\d,]+)<\/td>/g;
  const songs: KworbSong[] = [];
  for (const [, featuredMark, title, streams] of html.matchAll(rowPattern)) {
    songs.push({
      title: decodeEntities(title),
      streams: Number(streams.replace(/,/g, "")),
      isPrimaryArtist: !featuredMark,
    });
  }
  return songs.sort((a, b) => b.streams - a.streams);
}

// Spotify ids of every artist with a song that has ever been in the
// country's weekly top 200 (kworb's all-time "weekly totals" page, one
// per country). Country codes are kworb's lowercase ISO codes ("us").
export async function getArtistIdsChartingIn(countryCodes: string[]): Promise<Set<string>> {
  const ids = new Set<string>();
  for (const code of countryCodes) {
    const url = `https://kworb.net/spotify/country/${code}_weekly_totals.html`;
    const html = await fetchPage(url);
    if (html === null) throw new Error(`${url} returned 404 — kworb may not cover country "${code}"`);
    for (const [, id] of html.matchAll(/artist\/([A-Za-z0-9]+)\.html/g)) ids.add(id);
  }
  return ids;
}
