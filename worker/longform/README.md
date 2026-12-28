# Long-form artist stories

4–8 minute, 16:9 "The Story of <Artist>" videos for The Top 5 Songs channel.
Each one is drawn in pencil on notebook paper, Oversimplified-style, with a
visible pencil doing the drawing, one narrator, and real music-video clips
taped onto the page between scenes. They post on **Tuesdays and Fridays at
9 AM Pacific**.

## How it runs

1. **The writer.** A scheduled cloud Claude session runs Sunday and Wednesday
   mornings. It takes the next artist from `queue.json` that has no episode
   yet, researches them, writes `episodes/<slug>.json`, checks it with
   `node worker/longform/check.mjs`, and pushes it.
2. **The renderer.** That push starts `.github/workflows/longform.yml`, which
   runs `npm run publish-longform`:
   - One ElevenLabs take of the whole narration, cut into per-scene clips.
     The character timestamps say exactly when each `at` phrase is spoken.
   - Each scene's song: the official video, cut to its most-replayed
     stretch (YouTube's heatmap) unless `start` is given.
   - A render of the `LongForm` composition and the `LongFormThumbnail`
     still.
   - An upload to YouTube as **private with `publishAt`** set to the next
     free Tue/Fri 9 AM Pacific, at least 3 hours out. Then it sets the
     thumbnail.
   - A record in `published.json`. The video is also kept as the run's
     `longform-video` artifact for 7 days.
   - Before narrating, it tests one song download. YouTube often blocks
     GitHub's machines until the Mac's cookie refresher pushes fresh
     cookies. When that happens the episode is postponed with a warning
     and nothing is spent. The workflow also runs every 2 hours and
     retries any episode that isn't in `published.json` yet. If most
     song clips fail mid-run, it also stops rather than upload a video
     without music.
   - To re-make an episode by hand, run the workflow with `slug`. You
     can also give `publish_at` (ISO UTC) to target a specific slot.
3. **Review.** Until its publish time the video is private. Watch it in
   YouTube Studio (or the artifact). To stop it, change its visibility or
   delete it there.

Video order: scene 1 (the hook), then the title card ("The Story of …" with
`titleSong`), then the remaining scenes, then the outro. Each scene is its
own page: the narration plays while the pencil draws the scene's elements,
then the scene's song clip (if any) pops up taped to the page, then the page
turns.

Code: `src/remotion/LongForm/` (`catalog.ts` holds the drawings,
`elements.ts` the layout, timing and pencil, `LongForm.tsx` the composition)
and `src/jobs/publish-longform.ts`.

Local preview, with no upload:

```
cd worker
YTDLP_COOKIES_FROM_BROWSER=chrome npm run publish-longform -- <slug> --stills 150,900,2000
YTDLP_COOKIES_FROM_BROWSER=chrome npm run publish-longform -- <slug> --no-upload   # full video to ~/Desktop
npx tsx src/jobs/render-artist-history.ts LongFormCatalog --frames 0             # every drawing, sheet 1
npx tsx src/jobs/render-artist-history.ts LongFormCatalog2 --frames 0            # sheet 2
```

## Writing an episode

### Story

- **800–1,100 words** of narration across **10–14 scenes**. That's about 5–7
  minutes of narration, plus about 1 minute of song clips. The checker allows
  650–1,250 words and 8–16 scenes.
- Scene 1 is the **hook**: a vivid then-and-now, 50–80 words, ending with
  "This is the story of <Artist>."
- The voice is a wry, fast, friendly history teacher (think Oversimplified).
  Use short sentences, one joke or surprising detail per scene, and no
  clichés like "rose to fame", "took the world by storm" or "the rest is
  history".
- Go in chronological order after the hook: childhood, first music, the
  break, the first hit, the peak, setbacks, now. Cover setbacks and
  controversies honestly but briefly, and never make claims about crimes or
  health that aren't well documented.
- **Every fact must be checkable.** Verify dates, chart positions, sales and
  awards with at least two reliable sources (Wikipedia plus Billboard,
  Rolling Stone, NPR, the Grammys, and so on). When unsure, leave it out or
  soften it ("one of the biggest…").
- Write numbers the way they should be spoken: "twenty-two-year-old", "a
  hundred million". Years can stay as digits.
- The last scene ends with the question **"So, which <Artist> song is your
  favorite?"**
- Narration plays alone, and song clips play after it. Never write "listen
  to this" as if the music were under the voice.

### Songs

- Give at least 4 scenes (ideally 6–8) a `song`: a real, well-known song
  that fits that moment of the story. Clips are 8 seconds by default
  (`seconds` 5–12).
- Prefer giving `youtubeId`, the official video or visualizer from the
  artist's or label's channel, never a lyric or fan upload. Find it by
  searching YouTube; the ID is the 11 characters after `watch?v=`. Without
  one, the job searches "<artist> <title> official video".
- Leave out `start` and the job picks the most-replayed part, usually the
  chorus. For a feature on another artist's song, set `song.artist` (for
  example `"Cardi B, Bad Bunny & J Balvin"`).
- `titleSong` (required) plays under the title card: the artist's signature
  song. `outroSong` is optional; by default the title song continues.

### Drawing a scene

The page is 1920×1080. Positions are **fractions**: `x` runs 0 (left) to 1
(right), `y` runs 0 (top) to 1 (bottom).

- Keep `x` between **0.12 and 0.92**. Left of 0.1 is the notebook margin,
  and the checker rejects it.
- People and props are positioned by their **feet / base**: `y` 0.86–0.92
  stands them on the "floor". Floating things (sun, moon, cloud, plane,
  text, bubbles) go at `y` 0.2–0.5.
- `heading` (optional, at most 40 characters) is written across the top of
  the page first, like a notebook title. Keep other elements below `y` 0.14.
- Natural sizes at `scale` 1: a person is about 450 px tall (42% of the
  page); most props are 150–300 px. People usually use scale 0.8–1.0;
  buildings 0.6–1.2; small props 0.4–0.8.
- Use **3–7 elements per scene** (2–9 allowed). Leave space, and don't stack
  things on top of each other. Spread across the width, with roughly 0.15
  between people.
- **`at`**: a phrase copied exactly (case doesn't matter) from that scene's
  narration. The element starts drawing as those words are spoken. Give
  almost every element an `at`, in the order they're spoken, so the drawing
  follows the story. Elements without one are spread out between the cued
  ones.
- The pencil draws one thing at a time (a person takes about 2 s, a prop
  1–1.5 s, text about 0.05 s per letter). If a scene has more than it can
  draw in time, everything speeds up.

Element types:

| type | fields |
|---|---|
| `person` | `x, y, scale, flip`, look (below), `label` (name written under), `who` (a `cast` name) |
| `text` | `text` (use `\n` for a second line), `x, y` (centre), `size` (default 72; headline 90–160, notes 50–64), `color` |
| `arrow` | `from: [x, y]`, `to: [x, y]`, `curve` (-0.4..0.4, 0 = straight), `color` |
| `bubble` | `text` (≤ 60 characters), `x, y` (centre), `to: [x, y]` (the speaker's mouth; a person's head is about `y − 0.37 × scale` above their feet), `kind`: `speech` or `thought` |
| any prop | `x, y, scale, color, label, rotate, flip`; text-carrying props also take `text` |

Any element can also `move: { "to": [x, y], "at": "phrase", "seconds": 1.2 }`
to slide somewhere after it's drawn.

**Props** (`catalog.json` has the current list): microphone, micstand,
guitar, keyboard, drums, vinyl, goldrecord, cd, cassette, phone, laptop,
headphones, speaker, money, moneybag, trophy, gramophone (use it for a
Grammy, `color: "gold"`), star, heart, crown, car, bus, plane, house,
apartment, store*, school*, studio*, stadium, stage, crowd, skyline, palm,
tree, sun, moon, cloud, pin, globe, calendar*, contract*, clock, chart
(`text: "down"` for a falling line), camera, tv, radio, newspaper*,
bed, desk, suitcase, fire, lightning, question, exclamation, billboard*,
sign*, flag, x (a big red cross-out), check, piano, spotlight, ticket*,
grocerybag, note, door, bank*. Props marked * write their `text` on
themselves: keep it short, under about 14 characters.

**People.** Put recurring characters in `cast` and refer to them with
`"who"`; extra fields on the element override the cast look for that scene.
Look options (anything else is rejected):

- `skin`: light, tan, brown, dark
- `hair`: short, spiky, buzz, long, ponytail, bun, curly, afro, mohawk, dreads, cap, beanie, bald
- `hairColor`, `hatColor`, `shirt`, `pants`, `shoes`: any palette color or `#rrggbb`
- `outfit`: tshirt, hoodie, suit, jacket, dress, tanktop
- `expression`: happy, laugh, neutral, sad, surprised, angry, cool (adds sunglasses), determined
- `pose`: stand, wave, cheer, point, shrug, think, hold, sing, facepalm
- `holding`: any prop name (microphone switches to the sing pose, guitar to a playing pose)
- `accessory`: one or a list of headphones, chain, glasses, sunglasses, crown, earrings, tie, bunnyears
- `beard`: none, stubble, beard, mustache, goatee

**Palette**: red, blue, navy, green, yellow, orange, purple, pink, black,
white, gray, brown, gold, teal, tan, silver.

### Upload fields

- `upload.title`: at most 100 characters, curiosity first, artist name
  included. For example "The Story of Bad Bunny: From Grocery Bagger to
  the Super Bowl".
- `upload.description`: 2–3 short paragraphs (at most 3,500 characters), no
  `<` or `>`. Chapters (from the scenes' `chapter` fields) and the songs
  list are added automatically.
- `upload.tags`: 8–15 tags.
- `thumbnail.hook`: at most 36 characters, in capitals, the contrast that
  makes people click ("FROM GROCERY BAGGER TO SUPER BOWL").
  `thumbnail.person` is the artist's look, usually with sunglasses or
  holding a microphone.
- Every scene should have a `chapter` (a short title). Scene 1's is
  "Intro".

### Schema

```json
{
  "slug": "bad-bunny",
  "artist": "Bad Bunny",
  "createdAt": "2026-12-28T20:00:00Z",
  "voice": { "id": "IKne3meq5aSn9XLyUdCD", "name": "Charlie" },
  "cast": { "benito": { "skin": "tan", "hair": "buzz", "beard": "stubble", "shirt": "teal" } },
  "upload": { "title": "…", "description": "…", "tags": ["…"] },
  "thumbnail": { "hook": "FROM GROCERY BAGGER TO SUPER BOWL", "person": { "who": "benito", "expression": "cool", "holding": "microphone" } },
  "titleSong": { "title": "DtMF", "youtubeId": "v9T_MGfzq7I", "start": 84 },
  "scenes": [
    {
      "chapter": "Intro",
      "heading": "Vega Baja, 2016",
      "narration": "…",
      "elements": [
        { "type": "store", "text": "SUPERMARKET", "x": 0.24, "y": 0.86, "scale": 1.1, "at": "bagging groceries" },
        { "type": "person", "who": "benito", "holding": "grocerybag", "x": 0.43, "y": 0.88, "label": "Benito", "at": "Paper or plastic" }
      ],
      "song": { "title": "Diles", "youtubeId": "01dMxo5-_6I" }
    }
  ]
}
```

`episodes/bad-bunny.json` is a complete example. The narrator is ElevenLabs
**Charlie** (`IKne3meq5aSn9XLyUdCD`) for every episode, so the channel has
one voice. An episode uses about 5,000–6,500 of the account's 90,000
characters a month.
