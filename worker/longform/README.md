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
   - A render of the `LongForm` composition and three thumbnails for an
     A/B/C test (see "Thumbnail test" below).
   - An upload to YouTube as **private with `publishAt`** set to the next
     free Tue/Fri 9 AM Pacific, at least 3 hours out. Then it sets
     thumbnail A.
   - A record in `published.json`. The video is also kept as the run's
     `longform-video` artifact for 7 days.
   - Songs come first, before the paid narration. If YouTube refuses
     GitHub's machine, the episode is postponed with a warning and the Mac
     is asked for the missing songs. Its hourly job
     (`src/jobs/fetch-longform-songs.ts`) downloads them, keeps them in
     Supabase until the episode is uploaded, and starts the workflow again.
     The workflow also retries every 2 hours. A song that fails 3 times on
     the Mac is left out; if over half are missing, nothing is made.
   - To re-make an episode by hand, run the workflow with `slug`. You
     can also give `publish_at` (ISO UTC) to target a specific slot.
3. **Thumbnail test.** Each upload gets three thumbnails, rendered from
   `thumbnail.before/after/person`:
   - **A, split:** grey pencil "before" on the left, a torn edge, and the
     artist on a hot stage on the right.
   - **B, chalk:** chalkboard, spotlight, the old job crossed out, the
     peak in glowing yellow.
   - **C, torn:** the notebook page ripped open onto a stage with the
     artist bursting out.

   A is set on the video automatically. The YouTube API can't run a
   thumbnail test, so B and C are added by hand: download the
   `longform-thumbnails` artifact from the workflow run (kept 30 days),
   then in YouTube Studio open the video → Thumbnail → **Test & Compare**
   → upload A, B and C. YouTube splits viewers between them and picks the
   one with the most watch time. This test runs for The Weeknd, Taylor
   Swift and Drake (decided 2026-12-30). After that, keep the winning style
   and set `THUMB_TEST` in `src/jobs/publish-longform.ts` to just it.
4. **End screen.** The last 15 seconds (the outro) are laid out for
   YouTube's end screen: "Watch this next" with an empty box under it on the
   left, and "Subscribe!" with an empty space under it on the right. The
   YouTube API can't add end screens, so each upload needs it done once in
   Studio: open the video → Editor → End screen → **Import from video** → pick
   the last long-form video, then check that the video box sits under "Watch
   this next" and the subscribe circle under "Subscribe!" → Save.
5. **Review.** Until its publish time the video is private. Watch it in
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
- **Pronunciation.** Keep names spelled correctly in the narration, and add
  a `pronounce` entry for **every artist, album and song name the narration
  says** (and any other name a US narrator could get wrong: people, towns,
  Spanish or other non-English words). The narrator reads the respelling
  instead. Write respellings in lowercase syllables joined by hyphens, with
  the stressed syllable in capitals: `"Benito": "beh-NEE-toh"`,
  `"Un Verano Sin Ti": "oon veh-RAH-noh seen tee"`,
  `"The Weeknd": "The Weekend"`, `"DtMF": "D.T.M.F."`. A plain-English name
  that can't be misread still gets an entry, written as itself
  (`"Blinding Lights": "Blinding Lights"`). That shows it was checked. Keys
  match whole words, ignoring case, and the longest key wins, so you can list
  both `"Benito Antonio Martínez Ocasio"` and `"Benito"`. The checker rejects
  an episode when the artist's name or a song title appears in the narration
  without an entry.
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
  page); most props are 150–300 px.
- **Fill the page. Draw big.** Small drawings on a mostly white page look
  empty. People use scale **1.0–1.3**, buildings **1.0–1.5**, and props
  **0.8–1.4**. Don't go under 0.7 for anything that matters. Headline
  `text` is 110–160. Use the height too: put things above the floor
  (`y` 0.3–0.6) and avoid a single thin row along the bottom.
- Use **4–7 elements per scene** (2–9 allowed). Together they should cover
  most of the page from left to right and top to bottom. Don't stack things
  on top of each other: keep roughly 0.18 between people.
- When rendering, each drawing grows on its own (up to 1.5×, or more for
  small props) until it nearly touches a neighbour or the page edge. That
  fills any gaps left over. It never moves things into each other, so
  spacing them evenly lets everything grow the most.
- **Never a blank page.** The drawing starts while the page is turning, and
  the first element is drawn straight away whatever its cue. So make
  element 1 something that fits the scene's opening sentence, and give it an
  `at` from that sentence.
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
- `thumbnail`: the before → after contrast that makes people click.
  Three thumbnail styles are built from the same fields (see "Thumbnail
  test" below).
  - `person`: the artist now, usually `"expression": "cool"` with
    sunglasses and/or `"holding": "microphone"`.
  - `before`: `year` (e.g. `"2016"`), `label` (at most 18 characters, in
    capitals, e.g. `"GROCERY BAGGER"`), and `prop` (a catalog prop for the
    old life, e.g. `"grocerybag"`, `"laptop"`, `"car"`). There's an
    optional `person` for their look back then. By default it's today's
    look without the mic or sunglasses.
  - `after`: `year` and `label` (at most 12 characters, in capitals, e.g.
    `"SUPER BOWL"`, `"#1 IN WORLD"`, `"GRAMMYS"`).
  - Both labels must be true and checkable, like the narration.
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
  "pronounce": { "Benito": "beh-NEE-toh", "Vega Baja": "VAY-gah BAH-hah", "Bad Bunny": "Bad Bunny", "Diles": "DEE-less", "DtMF": "D.T.M.F." },
  "thumbnail": {
    "person": { "who": "benito", "expression": "cool", "holding": "microphone", "accessory": "sunglasses" },
    "before": { "year": "2016", "label": "GROCERY BAGGER", "prop": "grocerybag" },
    "after": { "year": "2026", "label": "SUPER BOWL" }
  },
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
