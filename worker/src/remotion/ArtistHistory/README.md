# Artist-history videos

A short told as pencil sketches that draw themselves on wide-ruled notebook paper. It has page turns between scenes, one continuous ElevenLabs narration, and 4–5 second clips of the real music videos taped onto the page at pivotal moments. Bad Bunny is the first (`BadBunnyTest.tsx`, composition `ArtistHistory-BadBunnyTest`, about 90s).

## Making one

1. **Research and script.** Each artist gets their own storyline built around their pivotal moments, not a template. Write one narration line per scene.
2. **Scenes.** Build the scenes with `sketchKit.tsx`, which provides strokes, handwriting, people, paper and the page turn. Bad Bunny's scenes are in `GroceryBagScene`, `LabelSigningScene`, `HotHundredScene` and `BadBunnyScenes`.
3. **Media.** Add the artist to `ARTISTS` in `src/jobs/make-artist-history-media.ts`, then run `npm run make-artist-history-media -- <slug>`. Copy the `voSeconds` it prints into the scene list.
4. **Render.** Run `npm run render-artist-history -- <composition-id>`, which writes to `~/Desktop`. Add `--frames 150,900` to spot-check stills first.
5. **Upload** by hand in YouTube Studio on the main channel. Studio uploads don't use the API quota the ranking pipeline relies on. Post between ranking runs.

Media goes in `worker/public/artist-history/<slug>/`, which is gitignored. The song clips are copyrighted.

## Decisions so far

- **Channel:** same channel as the ranking videos ("The Top 5 Songs"), uploaded by hand.
- **Trial:** test with 3 artists against the ranking baseline of about 1.1k day-one views before automating anything.
- **Style:**
  - No pencil sound effects; they sounded bad.
  - Notebook paper, not kraft paper.
  - Smaller handwriting in the darker orange (`ACCENT_LINE`) so it reads.
- **Narration:**
  - Record one take, so lines don't reset tone.
  - No dead air: the next line starts as the page turns.
  - Song clips play after a line, never over it, and fade out under the next one.
- **Ending:** the closing question is "Which <artist> song is your favorite?"

## Bad Bunny upload text

Title: `Bad Bunny Cut Ties With the Man Who Discovered Him`

Alternatives:
- `The Man Who Discovered Bad Bunny Apologized 7 Years Later`
- `How a Grocery Bagger Became Bad Bunny`

```
In 2016, Benito was bagging groceries in Vega Baja, Puerto Rico, and uploading songs to SoundCloud at night. DJ Luian heard "Diles" and signed him to Hear This Music.

Two years later he had a #1 on the Billboard Hot 100. Then, right before his first album, he left the label. Seven years after that, in front of all of Puerto Rico, DJ Luian walked on stage and apologized.

Which Bad Bunny song is your favorite? Tell us in the comments 👇

🎵 Songs in this video:
• Diles – Bad Bunny, Ozuna, Farruko, Arcángel, Ñengo Flow (2016)
• I Like It – Cardi B, Bad Bunny & J Balvin (2018)
• Tití Me Preguntó – Bad Bunny (2022)

#badbunny #benito #puertorico #musichistory #reggaeton #shorts
```
