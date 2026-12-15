// Once every ranking_item in a draft ranking has a downloaded song_clip
// (same readiness gate as generate-ranking-render-metadata.ts), picks the
// short on-screen hook line shown over the opening of the video ("CAN YOU
// GUESS #1? 🤔").
//
// Text only. This used to also write a spoken version and synthesize it
// with ElevenLabs, played over song #5 — but under the music it was hard
// to hear, so the voice was dropped (2026-12-15) along with the
// ElevenLabs subscription.

import { supabase } from "../lib/supabase.js";

const PERSONAL_HOOKS = ["PUT A FINGER DOWN IF YOU KNOW THESE 👇", "THIS RANKING MIGHT GET ME CANCELLED 💀"];

const DATA_HOOKS = ["THE NUMBERS DON'T LIE 📊", "CAN YOU GUESS #1? 🤔", "YOU'LL NEVER GUESS #1 😳"];

// Deterministic pick per ranking (not random), so re-running is stable.
function pickHook(hooks: string[], rankingId: string): string {
  let hash = 0;
  for (let i = 0; i < rankingId.length; i++) hash = (hash * 31 + rankingId.charCodeAt(i)) >>> 0;
  return hooks[hash % hooks.length];
}

interface RankingItemCheck {
  songs:
    | { song_clips: { status: string } | { status: string }[] | null }
    | { song_clips: { status: string } | { status: string }[] | null }[]
    | null;
}

function oneOf<T>(value: T | T[] | null): T | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

export async function generateIntroHook() {
  const { data: candidates, error } = await supabase
    .from("rankings")
    .select("id, source")
    .eq("status", "draft")
    .is("intro_on_screen_text", null)
    .returns<{ id: string; source: string }[]>();
  if (error) throw error;

  for (const ranking of candidates ?? []) {
    const { data: items, error: itemsError } = await supabase
      .from("ranking_items")
      .select("songs(song_clips(status))")
      .eq("ranking_id", ranking.id)
      .returns<RankingItemCheck[]>();
    if (itemsError) throw itemsError;

    if ((items ?? []).length < 5) continue;
    const allDownloaded = (items ?? []).every((item) => {
      const song = oneOf(item.songs);
      const clip = song ? oneOf(song.song_clips) : null;
      return clip?.status === "downloaded";
    });
    if (!allDownloaded) continue;

    const hook = pickHook(ranking.source === "personal" ? PERSONAL_HOOKS : DATA_HOOKS, ranking.id);
    const { error: updateError } = await supabase
      .from("rankings")
      .update({ intro_on_screen_text: hook })
      .eq("id", ranking.id);
    if (updateError) throw updateError;
    console.log(`ranking ${ranking.id}: intro hook "${hook}"`);
  }
}
