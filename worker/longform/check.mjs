#!/usr/bin/env node
// Checks long-form episode files before they're pushed. No dependencies,
// so the cloud writer session can run it with plain node:
//
//   node worker/longform/check.mjs worker/longform/episodes/bad-bunny.json
//
// Exits 1 on errors. publish-longform.ts runs the same checks.

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const catalog = JSON.parse(readFileSync(path.join(HERE, "catalog.json"), "utf8"));

const fold = (s) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"');

/** Index of `phrase` in `text` (case/quote-insensitive), or -1. */
export function findPhrase(text, phrase) {
  return fold(text).indexOf(fold(phrase.trim()));
}

const words = (s) => s.split(/\s+/).filter(Boolean).length;
const isColor = (c) => c === undefined || /^#[0-9a-f]{6}$/i.test(c) || catalog.colors.includes(c);
const isPair = (p) => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === "number" && n >= 0 && n <= 1);

export function checkEpisode(ep) {
  const errors = [];
  const warnings = [];
  const err = (m) => errors.push(m);
  const warn = (m) => warnings.push(m);

  if (!/^[a-z0-9-]+$/.test(ep.slug ?? "")) err("slug must be lowercase-with-dashes");
  if (!ep.artist) err("artist missing");
  if (!ep.createdAt || isNaN(Date.parse(ep.createdAt))) err("createdAt must be an ISO date");
  if (!ep.voice?.id) err("voice.id missing");

  const up = ep.upload ?? {};
  if (!up.title || up.title.length > 100) err("upload.title missing or over 100 characters");
  if (/[<>]/.test((up.title ?? "") + (up.description ?? ""))) err("upload title/description can't contain < or >");
  if (!up.description || up.description.length > 3500) err("upload.description missing or over 3500 characters (chapters and songs get added)");
  if (!Array.isArray(up.tags) || up.tags.join(",").length > 450) err("upload.tags must be an array, under 450 characters in total");

  const cast = ep.cast ?? {};
  const checkPerson = (p, where) => {
    for (const [k, allowed] of Object.entries(catalog.person)) {
      const v = p[k];
      if (v === undefined) continue;
      const vals = Array.isArray(v) ? v : [v];
      for (const x of vals) if (!allowed.includes(x)) err(`${where}: ${k} "${x}" isn't one of ${allowed.join(", ")}`);
    }
    for (const k of ["hairColor", "hatColor", "shirt", "pants", "shoes", "holdingColor"]) if (!isColor(p[k])) err(`${where}: ${k} "${p[k]}" isn't a palette color or #rrggbb`);
    if (p.holding && !catalog.props.includes(p.holding)) err(`${where}: holding "${p.holding}" isn't a prop`);
    if (p.who && !cast[p.who]) err(`${where}: who "${p.who}" isn't in cast`);
  };
  for (const [name, look] of Object.entries(cast)) checkPerson(look, `cast.${name}`);

  // Thumbnails: three styles (A/B/C test) built from a before → after contrast.
  const th = ep.thumbnail ?? {};
  if (!th.person) err("thumbnail.person missing");
  else checkPerson(th.person, "thumbnail.person");
  const b4 = th.before ?? {};
  const af = th.after ?? {};
  if (!b4.year || String(b4.year).length > 6) err('thumbnail.before.year missing or over 6 characters (e.g. "2016")');
  if (!b4.label || b4.label.length > 18) err('thumbnail.before.label missing or over 18 characters (e.g. "GROCERY BAGGER")');
  if (!b4.prop || !catalog.props.includes(b4.prop)) err(`thumbnail.before.prop "${b4.prop}" isn't a prop (the old life, e.g. "grocerybag")`);
  if (b4.person) checkPerson(b4.person, "thumbnail.before.person");
  if (!af.year || String(af.year).length > 6) err('thumbnail.after.year missing or over 6 characters (e.g. "2026")');
  if (!af.label || af.label.length > 12) err('thumbnail.after.label missing or over 12 characters (e.g. "SUPER BOWL")');
  if (th.hook && th.hook.length > 36) err("thumbnail.hook over 36 characters");

  if (!ep.titleSong?.title) err("titleSong.title missing");

  const scenes = ep.scenes ?? [];
  if (scenes.length < 8 || scenes.length > 16) err(`${scenes.length} scenes; use 8-16`);
  const narration = scenes.map((s) => s.narration ?? "").join("\n\n");
  const total = words(narration);
  if (total < 650 || total > 1250) err(`${total} words of narration; aim for 800-1100 (about 5-7 minutes)`);
  if (narration.length > 9500) err(`${narration.length} characters of narration; the voice request takes at most 9500`);

  // Phonetic respellings: the narrator reads these instead of the written names.
  const pr = ep.pronounce;
  if (!pr || typeof pr !== "object" || Array.isArray(pr)) err('pronounce missing: an object of { "Name as written": "respelling" } for the artist, album and song names in the narration');
  else {
    for (const [k, v] of Object.entries(pr)) {
      if (typeof v !== "string" || !v.trim() || v.length > 80) err(`pronounce "${k}": the respelling must be a non-empty string under 80 characters`);
      if (findPhrase(narration, k) < 0) warn(`pronounce "${k}" never appears in the narration`);
    }
    const covered = (name) => Object.keys(pr).some((k) => fold(k).includes(fold(name)) || fold(name).includes(fold(k)));
    const names = [ep.artist, ep.titleSong?.title, ep.outroSong?.title, ...scenes.map((s) => s.song?.title)].filter(Boolean);
    for (const n of new Set(names)) if (findPhrase(narration, n) >= 0 && !covered(n)) err(`"${n}" is said in the narration but has no pronounce entry; add one (write it as itself if a US narrator can't get it wrong)`);
  }
  let songs = 0;
  let chapters = 0;

  scenes.forEach((s, i) => {
    const at = `scene ${i + 1}`;
    if (!s.narration?.trim()) err(`${at}: narration missing`);
    else if (s.narration.length > 1100) err(`${at}: narration over 1100 characters; split the scene`);
    if (s.chapter) chapters++;
    if (s.heading && s.heading.length > 40) err(`${at}: heading over 40 characters`);
    const els = s.elements ?? [];
    if (els.length < 2 || els.length > 9) err(`${at}: ${els.length} elements; use 2-9`);
    let cued = 0;
    els.forEach((e, n) => {
      const w = `${at} element ${n + 1} (${e.type})`;
      const known = catalog.elements.includes(e.type) || catalog.props.includes(e.type);
      if (!known) err(`${w}: unknown type`);
      if (e.type === "arrow") {
        if (!isPair(e.from) || !isPair(e.to)) err(`${w}: arrow needs from and to as [x, y] fractions`);
      } else {
        if (typeof e.x !== "number" || e.x < 0.1 || e.x > 0.97) err(`${w}: x must be a number from 0.1 to 0.97 (left of 0.1 is the margin)`);
        if (e.y !== undefined && (typeof e.y !== "number" || e.y < 0.05 || e.y > 1.0)) err(`${w}: y must be 0.05-1.0`);
      }
      if (e.scale !== undefined && (e.scale < 0.2 || e.scale > 2.5)) err(`${w}: scale must be 0.2-2.5`);
      if ((e.type === "text" || e.type === "bubble") && !e.text) err(`${w}: needs text`);
      if (e.type === "text" && e.text && e.text.split("\n").some((l) => l.length * (e.size ?? 72) * 0.44 > 1500)) err(`${w}: a line is too wide for the page; shorten it or lower size`);
      if (e.type === "bubble" && e.text && e.text.length > 60) err(`${w}: bubble text over 60 characters`);
      if (e.to && e.type === "bubble" && !isPair(e.to)) err(`${w}: bubble to must be [x, y] fractions`);
      if (!isColor(e.color)) err(`${w}: color "${e.color}" isn't a palette color or #rrggbb`);
      if (e.type === "person") checkPerson(e, w);
      if (e.at) {
        if (findPhrase(s.narration ?? "", e.at) < 0) err(`${w}: at "${e.at}" isn't in the scene's narration`);
        else cued++;
      }
      if (e.move) {
        if (!isPair(e.move.to)) err(`${w}: move.to must be [x, y] fractions`);
        if (e.move.at && findPhrase(s.narration ?? "", e.move.at) < 0) err(`${w}: move.at "${e.move.at}" isn't in the narration`);
      }
    });
    if (els.length > 2 && cued === 0) warn(`${at}: no element has an "at" cue, so drawing won't follow the narration`);
    if (s.song) {
      songs++;
      if (!s.song.title) err(`${at}: song.title missing`);
      if (s.song.seconds !== undefined && (s.song.seconds < 5 || s.song.seconds > 12)) err(`${at}: song.seconds must be 5-12`);
      if (s.song.youtubeId !== undefined && !/^[\w-]{11}$/.test(s.song.youtubeId)) err(`${at}: song.youtubeId isn't an 11-character id`);
    }
  });
  if (songs < 4) err(`only ${songs} scenes have a song; use at least 4`);
  if (chapters < 3) err(`only ${chapters} scenes have a chapter; use at least 3 (YouTube needs 3 for chapters)`);
  if (!/\?\s*$/.test(scenes.at(-1)?.narration ?? "")) warn("the last scene usually ends by asking which song is their favorite");

  return { errors, warnings, stats: { scenes: scenes.length, words: total, characters: narration.length, songs, chapters } };
}

// CLI
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = process.argv.slice(2);
  if (!files.length) {
    console.error("usage: node worker/longform/check.mjs <episode.json> [...]");
    process.exit(2);
  }
  let bad = 0;
  for (const f of files) {
    let ep;
    try {
      ep = JSON.parse(readFileSync(f, "utf8"));
    } catch (e) {
      console.error(`✗ ${f}: not valid JSON (${e.message})`);
      bad++;
      continue;
    }
    const { errors, warnings, stats } = checkEpisode(ep);
    for (const w of warnings) console.log(`  warning: ${w}`);
    for (const e of errors) console.log(`  error: ${e}`);
    console.log(`${errors.length ? "✗" : "✓"} ${f}: ${stats.scenes} scenes, ${stats.words} words (~${(stats.words / 160).toFixed(1)} min narration), ${stats.songs} songs, ${stats.chapters} chapters`);
    if (errors.length) bad++;
  }
  process.exit(bad ? 1 : 0);
}
