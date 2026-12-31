# Roblox origin Shorts pipeline

Short (≤30 s, 9:16) Roblox-style artist origin stories on the YouTube channel:
the wildest moment of their story, with "GUESS WHO?" on screen → what the
artist did before fame → "Congratulations, you
just made… <Artist>" → their biggest song (by Spotify streams). The same
Roblox-video track ("Backrooms: Dreamcore", queue.json's `background`) plays
quietly under every Short until "Congratulations". Voices rotate between
ElevenLabs and Higgsfield presets.

Schedule: 1 a day, 2 on Saturday and Sunday.

```
cloud Claude session (scheduled, Higgsfield connector)        GitHub Actions (roblox-short.yml)
  9 AM PT daily + 4 PM PT Sat/Sun                                on push of worker/roblox/made/**
  next queue.json entry → character, stills, clips    ──push──▶   narration (ElevenLabs) or download (Higgsfield)
  (+ narration if Higgsfield voice)                              tighten pauses, time captions, background + song via yt-dlp
  writes made/<slug>.json                                        render "RobloxShort", YouTube public + TikTok draft
                                                                 published.json on main
```

Files:

- `queue.json`: the researched entries, made in order. Add more at the end;
  the cloud session stops making videos when every entry is made.
- `made/<slug>.json`: written by the cloud session, `{slug, madeAt, clips[], voiceUrl?, faces?}`.
- `published.json`: written by the workflow, one record per upload.
- Code: `worker/src/jobs/publish-roblox-short.ts`, composition
  `worker/src/remotion/RobloxShort/RobloxShort.tsx` (id `RobloxShort`).

Local test (renders to the Desktop, no upload):
`npm run publish-roblox-short -- <slug> --no-upload` (from `worker/`).

Redo the thumbnails of published Shorts (no slug = all of them):
`npm run publish-roblox-short -- [slug] --thumbnails`, add `--no-upload` to
only save them to the Desktop.

Writing a queue entry:

- `script` is spoken exactly as written, about 55–60 words so the Short stays
  under 30 s. Respell names the voice gets wrong and map them back in
  `display` (key = the word as it appears in the script, punctuation included).
- **Open on the wildest moment**, not the setup: "She puts on a cow suit,
  sticks fries up her nose, and hits record." On the Billie Eilish Short 74% of
  viewers swiped away during "In this town, there's a…" (2026-12-31), so that
  opening is gone. The first sentence is under 20 words, true, and makes you
  want the rest; the first shot shows exactly that, with the character big and
  close to the camera. "GUESS WHO?" is added over the first 2 seconds.
- **Keep the artist a mystery.** Until the reveal, never say the artist's name
  (first, real or stage name) or name their town, or any other town or city.
  Describe the person instead ("this burger cook"). List
  the hometown and real/stage names in `secret`; `node worker/roblox/check.mjs`
  fails if any of them, or the artist's name, is spoken too early. The
  publisher runs the same check before paying for a narration.
- `upload.title` keeps the secret too: the hook, then `… Guess Who 🎤`. The
  artist's name goes in the description and tags, for search.
- `upload.thumbnail`: `hook`, two or three words for the life before fame
  ("COW SUIT"), and `shot`, the shot that shows it (0 = first). The finale and
  a big "???" are added automatically.
- It must end `Congratulations, you just made... <Artist>.`
- `shots[].from` is the phrase the shot starts on (first shot starts at 0,
  the last shot runs to the end, through the song). 4 shots is the norm.
- `biggest.start`: seconds into the YouTube video; it plays 5.5 s from
  there, so use the most-replayed part. `breakout` is reference only now.

---

## Instructions for the scheduled cloud session

You are making the clips for ONE Roblox Short. Do only this; do not render,
upload, or edit any other file.

1. **Pick the entry.** Read `worker/roblox/queue.json`. Take the first entry
   whose slug has no `worker/roblox/made/<slug>.json` on main and no remote
   branch `claude/roblox-<slug>` (`git ls-remote --heads origin`). If there is
   none, stop and report "queue is empty, add entries". Run
   `node worker/roblox/check.mjs <slug>`; if it fails, stop and report why.
2. **Budget.** Call the Higgsfield `balance` tool. If fewer than 60 credits
   are left, stop and report the balance. Call `get_memory` once.
3. **Character** (only if any shot has `"character": true`): `generate_image`
   with `model: "auto"`, `use_case: "characters"`, `aspect_ratio: "9:16"`,
   `count: 1`, `prompt: entry.character`. Keep its job id.
4. **Stills:** one `generate_image_batch` call, one request per shot, in shot
   order: `model: "auto"`, `use_case: "film_story"`, `aspect_ratio: "9:16"`,
   `prompt: shot.still`, and when `shot.character` is true
   `medias: [{"value": <character job id>, "role": "image"}]`.
5. **Check every image.** Download each result URL with curl into the
   scratch dir and look at it with Read. Regenerate (at most twice per image)
   any that has visible letters/words/garbled text, looks like a realistic or
   Pixar-style render instead of an in-game Roblox screenshot, or doesn't
   show what the prompt asks for.
6. **Clips:** one `generate_video_batch` call, one request per still, same
   order: `model: "grok_video_v15_lite"`, `duration: 6`,
   `aspect_ratio: "9:16"`, `resolution: "720p"`,
   `medias: [{"value": <still job id>, "role": "start_image"}]`,
   `prompt: shot.motion`. Wait with `jobs_wait`. Every clip must finish; retry
   a failed one once.
7. **Narration** (only if `entry.voice.engine` is `"higgsfield"`):
   `generate_audio` with `model: "seed_audio_1_5"`, `prompt: entry.script`,
   `voice_type: "preset"`, `voice_id: entry.voice.id`,
   `voice_style: "Casual, hyped YouTuber telling a story to a friend in one breath, smooth and continuous with no pauses between sentences, then a dramatic slow-down only on 'Congratulations, you just made... <Artist>'"`,
   `format: "mp3"`, `sample_rate: 44100`. (ElevenLabs voices are made by the
   workflow, not here.)
8. **Manifest:** write `worker/roblox/made/<slug>.json`:
   ```json
   { "slug": "<slug>", "madeAt": "<now, UTC ISO-8601>", "clips": ["<clip 1 mp4 URL>", "..."], "voiceUrl": "<mp3 URL, Higgsfield voices only>",
     "faces": { "before": [0.27, 0.44, 0.09], "after": [0.5, 0.47, 0.05] } }
   ```
   `clips` has exactly one URL per shot, in shot order (the direct
   `https://…cloudfront.net/…mp4` result URLs).
   `faces` frames the thumbnail: where the artist's face is in two of your
   stills, `before` = shot number `entry.upload.thumbnail.shot` (0 is the
   first) and `after` = the last shot. Each is `[x, y, head]`: the centre of
   the face from the left and from the top, and the height of the head with
   hair, all as fractions of the image (0 to 1). Look at the stills again and
   measure; don't copy the example numbers.
9. **Push:** commit only that file (`Roblox clips: <Artist>`) and push to
   main. If pushing to main is refused, push it to a new branch
   `claude/roblox-<slug>` instead. The push starts the GitHub workflow that
   finishes and publishes the Short.
10. Report the artist, the credits used, and the balance left.
