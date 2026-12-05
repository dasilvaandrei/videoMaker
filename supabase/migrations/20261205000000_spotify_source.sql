-- Last.fm put its whole API behind a paid Pro subscription (error 33 on
-- every call from 2026-12-03), so the automated non-YouTube ranking now
-- comes from Spotify stream counts (see worker/src/jobs/fetch-spotify-rankings.ts).
-- 'lastfm' stays allowed for the rankings already made with it.

alter table rankings drop constraint rankings_source_check;
alter table rankings add constraint rankings_source_check
  check (source in ('lastfm', 'spotify', 'youtube', 'personal'));
