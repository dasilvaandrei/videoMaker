// Ranks an artist's songs by all-time Spotify streams (from kworb.net —
// see lib/kworb.ts) and turns the top 5 into a rankings row + 5
// ranking_items. Replaced a Last.fm version after Last.fm put its whole
// API behind a paid Pro subscription (every call returned error 33,
// "Pro Required", from 2026-12-03).
//
// Only songs led by the artist count — kworb marks features and duets
// where someone else is listed first, and those are skipped, matching the
// "primarily credited" wording in the caption.

import { loadArtistRoster } from "../config/artists.js";
import { getArtistSongs } from "../lib/kworb.js";
import { dedupeByNormalizedTitle } from "../lib/songTitle.js";
import { supabase } from "../lib/supabase.js";

function todayLabel(): string {
  return new Date().toISOString().slice(0, 10);
}

// See fetch-youtube-rankings.ts for why `onlyArtistNames` exists. Returns
// how many rankings were queued — 0 when kworb has no page for the artist
// or fewer than 5 songs they lead, so the caller can pick someone else.
export async function fetchSpotifyRankings(onlyArtistNames?: string[]): Promise<number> {
  let queued = 0;
  const roster = loadArtistRoster().filter((a) => !onlyArtistNames || onlyArtistNames.includes(a.name));
  const periodLabel = todayLabel();

  for (const artistConfig of roster) {
    if (!artistConfig.spotifyId) {
      console.warn(`${artistConfig.name}: no spotifyId in artists.json (re-run expand-artist-roster), skipping`);
      continue;
    }

    // A song often appears more than once (single, album version,
    // remaster) — songs are already most-streamed first, so deduping by
    // normalized title keeps the bigger one.
    const songs = (await getArtistSongs(artistConfig.spotifyId)).filter((s) => s.isPrimaryArtist);
    const top5 = dedupeByNormalizedTitle(songs, (s) => s.title).slice(0, 5);
    if (top5.length < 5) {
      console.warn(`${artistConfig.name}: only ${top5.length} Spotify songs found, skipping`);
      continue;
    }

    const { data: artist, error: artistError } = await supabase
      .from("artists")
      .upsert({ name: artistConfig.name }, { onConflict: "name" })
      .select("id")
      .single();
    if (artistError) throw artistError;

    const { data: ranking, error: rankingError } = await supabase
      .from("rankings")
      .upsert(
        { artist_id: artist.id, source: "spotify", period_label: periodLabel },
        { onConflict: "artist_id,source,period_label" }
      )
      .select("id")
      .single();
    if (rankingError) throw rankingError;

    for (const [index, track] of top5.entries()) {
      const { data: song, error: songError } = await supabase
        .from("songs")
        .upsert({ artist_id: artist.id, title: track.title }, { onConflict: "artist_id,title" })
        .select("id")
        .single();
      if (songError) throw songError;

      const { error: itemError } = await supabase.from("ranking_items").upsert(
        {
          ranking_id: ranking.id,
          song_id: song.id,
          rank: index + 1,
          metric_label: `${track.streams.toLocaleString("en-US")} streams`,
          metric_value: track.streams,
        },
        { onConflict: "ranking_id,rank" }
      );
      if (itemError) throw itemError;
    }

    console.log(`${artistConfig.name}: queued Spotify ranking ${ranking.id} (${periodLabel})`);
    queued++;
  }
  return queued;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  fetchSpotifyRankings()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
