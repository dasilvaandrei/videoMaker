-- Marks videos rendered with the #1 song hidden as "???" (see
-- RankingCountdown.tsx's mysteryNumberOne). publish-post.ts uses it to
-- ask for guesses in that video's description and to put the answer in
-- the next published video's description. Older renders stay false, so
-- they don't get a teaser that doesn't match what's on screen.
alter table ranking_videos add column mystery_number_one boolean not null default false;
