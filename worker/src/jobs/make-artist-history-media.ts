// One-off, run by hand: builds the narration and song clips for an
// artist-history video (src/remotion/ArtistHistory/) into
// public/artist-history/<slug>/, which is gitignored.
//
//   npm run make-artist-history-media -- bad-bunny            # everything
//   npm run make-artist-history-media -- bad-bunny narration  # voice only
//   npm run make-artist-history-media -- bad-bunny clips      # songs only
//
// Narration is ONE ElevenLabs take of the whole script, so the delivery
// flows from line to line, then cut into vo-<i>.mp3 per scene. The cut
// points come from the real pauses in the audio: ElevenLabs' character
// timestamps drift up to ~0.3s behind the audio over a long take, and
// cutting on them clipped the last word of lines ("...on the pla-").
// The timestamps are only used to tell which pause is which line break.
// After regenerating, copy the printed durations into the scene list's
// voSeconds (e.g. BadBunnyTest.tsx).
//
// Song clips are short sections of the official videos, loudness-
// normalised so none jumps out over the narration. They are copyrighted:
// keep them out of git.
//
// Needs ELEVENLABS_API_KEY / ELEVENLABS_VOICE_ID (../.env), yt-dlp, ffmpeg.

import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface Clip {
  name: string; // output file: <name>.mp4
  videoId: string;
  start: number; // seconds into the video
  seconds: number;
}

interface ArtistMedia {
  // Spoken text, one line per scene. Spanish names are respelled
  // phonetically so the voice says them right; the on-screen text in the
  // scenes keeps the real spelling.
  lines: string[];
  clips: Clip[];
}

const ARTISTS: Record<string, ArtistMedia> = {
  "bad-bunny": {
    lines: [
      "Bad Bunny cut ties with the man who discovered him... and seven years later, that man apologized in front of all of Puerto Rico.",
      "2016. Benito bags groceries in Vega Baha, Puerto Rico... and uploads songs to SoundCloud at night. One of them is called Dee-less.",
      "D.J. Lwee-ahn, a producer, hears it... and signs the twenty-two-year-old to his label, Hear This Music.",
      "Two years later, I Like It, with Cardi B and J Balvin, hits number one on the Billboard Hot 100.",
      "Then, right before his first album, he posts: I'm no longer part of Hear This Music. He says he produces his own music.",
      "He drops Por Siempre on Christmas Eve, 2018, with a new label, Ree-mas.",
      "Then he takes over. The first all-Spanish album to hit number one on the Billboard 200. The most-streamed artist on the planet.",
      "September 2025. At his Puerto Rico residency, D.J. Lwee-ahn walks on stage and apologizes: I was very immature, and I disrespected you. Then they perform the song that started it all.",
      "Five months later: Album of the Year... and the Super Bowl. Which Bad Bunny song is your favorite? Comment below.",
    ],
    clips: [
      // Diles (official audio, Hear This Music channel): two different
      // sections from the loud body of the song; its intro is quiet.
      { name: "diles", videoId: "UWV41yEiGq0", start: 40, seconds: 4.5 },
      { name: "diles-reunion", videoId: "UWV41yEiGq0", start: 80, seconds: 4.5 },
      // Start at YouTube's "most replayed" peak when they were picked.
      { name: "ilikeit", videoId: "xTlNMmZKwpA", start: 14.9, seconds: 5 },
      { name: "titi", videoId: "Cr8K88UcO0s", start: 57.7, seconds: 5 },
    ],
  },
};

const VOICE_SETTINGS = { stability: 0.5, similarity_boost: 0.8, style: 0.5, use_speaker_boost: true, speed: 1.15 };

function run(cmd: string, args: string[]): string {
  return execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function duration(file: string): number {
  return Number(run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).trim());
}

// Pauses in the take, as [start, end] seconds. silencedetect reports on stderr.
function pauses(file: string): Array<[number, number]> {
  const result = spawnSync("ffmpeg", ["-nostats", "-i", file, "-af", "silencedetect=noise=-38dB:d=0.18", "-f", "null", "-"], { encoding: "utf8" });
  if (result.status !== 0) throw new Error(`silencedetect failed: ${result.stderr}`);
  const starts = [...result.stderr.matchAll(/silence_start: ([\d.]+)/g)].map((m) => Number(m[1]));
  const ends = [...result.stderr.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  return starts.map((s, i) => [s, ends[i] ?? s] as [number, number]);
}

async function makeNarration(dir: string, lines: string[]) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID;
  if (!apiKey || !voiceId) throw new Error("ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID must be set");

  const text = lines.join(" ");
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "xi-api-key": apiKey },
    body: JSON.stringify({ text, model_id: "eleven_multilingual_v2", voice_settings: VOICE_SETTINGS }),
  });
  if (!res.ok) throw new Error(`ElevenLabs request failed: ${res.status} ${await res.text()}`);
  const json = (await res.json()) as {
    audio_base64: string;
    alignment: { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] };
  };
  const full = path.join(dir, "vo-full.mp3");
  writeFileSync(full, Buffer.from(json.audio_base64, "base64"));
  const a = json.alignment;
  if (a.characters.join("") !== text) throw new Error("ElevenLabs alignment doesn't match the script text");

  // For each line break: the timestamp estimate, then the real pause it
  // belongs to, which is the first pause of at least 0.3s that hasn't
  // ended before the estimate and starts no more than 0.6s after it.
  const found = pauses(full);
  const cuts = [0];
  let idx = 0;
  for (let i = 0; i < lines.length - 1; i++) {
    idx += lines[i].length; // the joining space
    const estimate = (a.character_end_times_seconds[idx - 1] + a.character_start_times_seconds[idx + 1]) / 2;
    const pause = found.find(([s, e]) => e >= estimate && s <= estimate + 0.6 && e - s >= 0.3);
    if (!pause) console.warn(`lines ${i}/${i + 1}: no pause near ${estimate.toFixed(2)}s, cutting on the estimate`);
    cuts.push(pause ? (pause[0] + pause[1]) / 2 : estimate);
  }
  const total = duration(full);
  cuts.push(total);

  const seconds: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    const d = cuts[i + 1] - cuts[i];
    // -ss before -i so the fade times are relative to the piece, not the take.
    run("ffmpeg", ["-v", "error", "-y", "-ss", String(cuts[i]), "-t", String(d), "-i", full,
      "-af", `afade=t=in:d=0.02,afade=t=out:st=${Math.max(0, d - 0.03)}:d=0.03`, path.join(dir, `vo-${i}.mp3`)]);
    seconds.push(Number(d.toFixed(2)));
  }
  console.log(`narration: ${total.toFixed(2)}s total`);
  console.log(`voSeconds per scene: ${seconds.join(", ")}`);
}

function makeClips(dir: string, clips: Clip[]) {
  for (const clip of clips) {
    const raw = path.join(dir, `${clip.name}.raw.mp4`);
    rmSync(raw, { force: true });
    run("yt-dlp", ["--no-warnings", "-q", "-f", "bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[height<=720]",
      "--download-sections", `*${clip.start}-${clip.start + clip.seconds}`, "--force-keyframes-at-cuts",
      "--merge-output-format", "mp4", "-o", raw, `https://www.youtube.com/watch?v=${clip.videoId}`]);
    run("ffmpeg", ["-v", "error", "-y", "-i", raw, "-c:v", "libx264", "-preset", "fast", "-crf", "20",
      "-c:a", "aac", "-af", "loudnorm=I=-16:TP=-1.5", path.join(dir, `${clip.name}.mp4`)]);
    rmSync(raw, { force: true });
    console.log(`clip: ${clip.name}.mp4`);
  }
}

async function main() {
  const [slug, only] = process.argv.slice(2);
  const media = slug ? ARTISTS[slug] : undefined;
  if (!media) throw new Error(`usage: make-artist-history-media <${Object.keys(ARTISTS).join("|")}> [narration|clips]`);
  const dir = path.join(__dirname, "../../public/artist-history", slug);
  mkdirSync(dir, { recursive: true });
  if (only !== "clips") await makeNarration(dir, media.lines);
  if (only !== "narration") makeClips(dir, media.clips);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
