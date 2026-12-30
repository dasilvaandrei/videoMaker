---
name: youtube-end-screen
description: Add (or check) the YouTube end screen on a channel video through YouTube Studio in the user's Chrome — a Subscribe element plus a recommended video over the last 15–20 seconds. Use when the user says "do the end screen for <artist/video>", after a long-form upload, or asks whether a video has an end screen. Also covers starting the A/B/C thumbnail Test & Compare. The YouTube API can't do either, so this is browser-only.
---

# YouTube end screen (Studio, via Chrome)

The YouTube Data API has no end-screen or thumbnail-test endpoints, so these
are done by hand in YouTube Studio with the Claude in Chrome tools. The user
chose this (2026-12-30) over any unattended Studio automation: only do it
when asked, in their own logged-in Chrome.

## Which video

- Long-form uploads are listed in `worker/longform/published.json`
  (`youtubeVideoId`, `publishAt`). Use the newest record for the artist.
  An artist can have two records (a re-upload): check which one is
  **Public / Scheduled** in Studio. The other is usually a private leftover.
- Each long-form run's GitHub summary also links the video's Studio pages.

## Steps

1. Load the Chrome tools in one ToolSearch call (tabs_context_mcp, navigate,
   computer, find, get_page_text, tabs_close_mcp), then navigate to
   `https://studio.youtube.com/video/<id>/edit`.
2. **Channel.** The same Google account has several channels. If Studio shows
   "Oops, something went wrong" or the top-left channel isn't **The Top 5
   Songs**, open the avatar (top right) → **Switch account** → **The Top 5
   Songs**, then load the video URL again. Tell the user at the end that
   Studio in their Chrome now stays on that channel.
3. In the right column, click the **End screen** pencil. (`find` "End screen
   button" returns a ref if the coordinates are unclear.)
4. **Check first.** If elements are already on the timeline (e.g.
   "Subscribe: The Top 5 Songs" and "Video: Best for viewer") and **Save**
   is greyed out, it's already done. Close with **Discard changes** (with
   no edits this only closes the editor) and report back. Don't re-add.
5. **If it's empty**, pick the **"1 video, 1 subscribe"** template, or
   **Import from video** → the previous long-form episode. Then:
   - Video element: **Best for viewer** (or "Most recent upload").
   - Position (videos made since commit 9564305, with the 15-second end-screen
     outro): video box under the drawn "Watch this next" (left), subscribe
     circle under "Subscribe!" (right). Older videos have no reserved space,
     so put them in the default spots.
   - Timing: the elements should cover the last 15–20 seconds (the
     template does this).
   - Take a screenshot to check, then click **Save**. The yellow
     "won't display for private videos" note is normal for scheduled
     videos.
6. Close the tab with tabs_close_mcp.

## Thumbnail A/B/C test (same place, when asked)

On the video's Details page → **Thumbnail** → **Test & Compare** → upload
the A, B and C files (from the run's `longform-thumbnails` artifact; get them
with `gh run download <run-id> -n longform-thumbnails -D <scratchpad dir>`).
Uploading a file means picking it in the OS file dialog. If the Chrome tools
can't drive that dialog, give the user the file paths instead. If "Test &
Compare" is missing, the channel needs advanced features (Settings →
Channel → Feature eligibility) or the video must be public first.

## Rules

- Only the video(s) the user named. If you see another video missing an end
  screen, mention it and ask; don't fix it unasked (it's public content).
- Never change title, description, visibility, monetization or anything
  else on the page. If Studio shows "Undo changes / Save" active on the
  Details page after you leave, you touched something: undo it.
- Report notices you see (e.g. "Partially blocked" = a copyright claim on a
  song clip blocking it in some countries; details under **Claims**).
