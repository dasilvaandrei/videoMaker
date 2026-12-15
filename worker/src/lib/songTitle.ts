// Shared song-title normalization for deduping near-identical entries
// that are really the same underlying song before they get treated as
// distinct ranking slots. Discovered from two real cases: Dua Lipa's
// Top-track lists can list "Levitating" and "Levitating (feat. DaBaby)"
// as two separate entries (same song, same official video), and Calvin
// Harris's YouTube ranking separately listed "Satisfy (Official
// Visualiser)" and "Satisfy (Official Audio)" — same underlying song,
// two different uploads.
//
// Stripping bracketed content (feat./remix/official video/audio/
// visualiser/lyric video labels) and common hyphenated version suffixes
// collapses both cases to the same key, so only the more popular
// instance survives.
//
// Tradeoff: a genuinely different song whose real title happens to use
// parentheses (rare) could get over-merged with another song sharing the
// same base title — accepted as a much smaller risk than showing the
// same clip twice in a 5-song ranking.
export function normalizeSongTitleForDedup(title: string): string {
  return title
    .toLowerCase()
    .replace(/[([][^)\]]*[)\]]/g, "")
    .replace(
      /\s*-\s*(remix|live|acoustic|radio edit|edit|sped up|slowed(?: down)?|extended|instrumental|vip(?: mix)?|mix|version)\b.*$/i,
      ""
    )
    .replace(/\b(feat\.?|ft\.?)\s+.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Keeps the first occurrence of each normalized title, dropping the
// rest — callers should pass items already sorted by popularity so
// "first" means "most popular".
export function dedupeByNormalizedTitle<T>(items: T[], getTitle: (item: T) => string): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    const key = normalizeSongTitleForDedup(getTitle(item));
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

// The title as shown on screen: just the song name. YouTube upload titles
// carry the artist and upload labels ("Juice WRLD - Lucid Dreams
// (Official Music Video)"), which at a big font size would wrap onto
// several lines; this gives "Lucid Dreams". Features are dropped too.
export function displaySongTitle(title: string, artistName: string): string {
  let t = title;
  // "Artist - Song" / "Artist – Song" / "Artist: Song", including a
  // collab credit like "Faouzia & John Legend - Minefields": anything
  // before the first dash/colon that starts with the artist's name.
  const escaped = artistName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const prefix = new RegExp(`^\\s*${escaped}\\b[^-–—:|]*?\\s*[-–—:|]\\s*`, "i");
  t = t.replace(prefix, "");
  t = t
    .replace(/[([][^)\]]*[)\]]/g, "")
    .replace(/\b(feat\.?|ft\.?)\s+.*$/i, "")
    .replace(/\b(official\s+(music\s+)?video|official\s+audio|official\s+m\/?v|lyric\s+video|visuali[sz]er|music\s+video|m\/v)\b.*$/i, "")
    .replace(/\s*[|]\s*.*$/, "")
    .replace(/\s+/g, " ")
    .replace(/[\s\-–—:]+$/, "")
    .trim();
  // K-pop style: "BTS 'Dynamite'" — the song is the quoted part.
  const quoted = t.match(/['‘"“]([^'’"”]+)['’"”]/);
  if (quoted && t.toLowerCase().startsWith(artistName.toLowerCase())) t = quoted[1].trim();
  return t || title;
}
