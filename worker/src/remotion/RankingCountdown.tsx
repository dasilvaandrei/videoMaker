// The countdown composition every ranking video goes through: it opens
// straight on song #5 with the music at full volume, a text-only hook
// (IntroHookBanner) over the gameplay half for the first couple of
// seconds, then a giant per-song card (NowPlayingCard), and a persistent, multi-color title header throughout, with a
// "scoreboard" sidebar (see ScoreboardSidebar) that fills in with each
// song's title as it's revealed and keeps every prior one visible — by
// the final segment the whole board is lit up. Visual language (gradient
// scrim, Anton/Inter fonts, freeze-on-last-frame for a clean
// auto-thumbnail) carried over from the old HighlightClip.tsx, which
// this composition replaces now that a "render" means 5 clips stitched
// together, not one.

import {
  AbsoluteFill,
  Audio,
  Freeze,
  Img,
  Loop,
  OffthreadVideo,
  Sequence,
  Series,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { loadFont as loadRankFont } from "@remotion/google-fonts/Anton";
import { loadFont as loadBodyFont } from "@remotion/google-fonts/Inter";

const { fontFamily: rankFontFamily } = loadRankFont();
const { fontFamily: bodyFontFamily } = loadBodyFont("normal", {
  weights: ["400", "700", "800", "900"],
  subsets: ["latin"],
});

export interface RankingSegmentData {
  videoSrc: string;
  rank: number;
  songTitle: string;
  metricLabel: string | null;
  // Real length of the licensed song clip — this drives the segment's
  // on-screen time directly (see resolve-song-clips.ts for why it's set
  // where it is: long enough to actually hear the song, short enough to
  // stay a reasonable countdown-video length).
  durationInSeconds: number;
}

export type RankingCountdownProps = {
  artistName: string;
  sourceBadge: string;
  // Small print shown under the header — the "primary artist credit
  // only, no features" caveat on automated (Spotify/YouTube) rankings,
  // since those sources rank by the artist's *own* catalog and silently
  // miss their biggest feature/collab hits (e.g. a Bzrp Music Session
  // credited to the producer, not the featured vocalist). Personal
  // rankings have no need for this.
  disclaimer?: string | null;
  // Bold hook text shown over the first seconds of song #5 (e.g. "CAN YOU
  // GUESS #1?") — see generate-intro-hook.ts. null/undefined skips it.
  // There's no spoken intro any more: the voice got drowned out by the
  // music, so the hook is text only and the music plays at full volume.
  introText?: string | null;
  // GTA gameplay filling the bottom half for the whole video, intro
  // through #1 (see config/gameplayLoops.ts). Muted. Loops every
  // gameplayLoopSeconds in case the video outlasts the clip. Falls back to
  // a plain dark half if unresolved.
  gameplayLoopSrc?: string | null;
  gameplayLoopSeconds?: number | null;
  // Ordered 5 -> 1, i.e. playback order (the reveal builds to #1).
  segments: RankingSegmentData[];
  // Hides #1's title as "???" (card and list) so viewers comment their
  // guess; publish-post.ts puts the answer in the next video's caption.
  // The #1 clip still plays, so fans can recognise it.
  mysteryNumberOne?: boolean | null;
  // Affiliate sponsor segment (see config/sponsors.ts), inserted after
  // song #4. null/undefined skips it entirely — no sponsor active yet,
  // or this ranking's rotation didn't pick one.
  sponsorName?: string | null;
  sponsorAffiliateUrl?: string | null;
  sponsorVoSrc?: string | null;
  sponsorVoDurationSeconds?: number | null;
  // Cycles through during the segment (see SponsorSegment) rather than
  // holding on one static image the whole time.
  sponsorAssetUrls?: string[];
  sponsorAssetType?: "video" | "image" | null;
  sponsorBgLoopSrc?: string | null;
};

export function segmentDurationInSeconds(segment: RankingSegmentData): number {
  return segment.durationInSeconds;
}

// Interstitial between #2 and #1 — the suspense beat right before the
// reveal is exactly when a viewer is most locked in, so it's the best
// place in the video to ask for a follow without costing retention.
//
// This overlays on top of #2's own clip for its last FOLLOW_POPUP_SECONDS
// rather than cutting to a separate silent scene — render-ranking-videos.ts
// already downloads more of #2's clip than it normally displays (the
// shared 9.5s download vs. the usual 7.5s on-screen length), specifically
// so this extra stretch has real, already-licensed audio to keep playing
// under the popup instead of dead silence.
export const FOLLOW_POPUP_SECONDS = 1.6;

const FollowPopup: React.FC<{ frame: number }> = ({ frame }) => {
  const { fps, width } = useVideoConfig();

  const scale = spring({
    frame,
    fps,
    config: { damping: 9, stiffness: 140, mass: 0.6 },
  });
  const opacity = interpolate(frame, [0, 6], [0, 1], { extrapolateRight: "clamp" });

  // Centred on the whole screen, like the song cards, with the screen
  // dimmed behind it so the list's titles don't show through around it.
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        backgroundColor: `rgba(0,0,0,${0.6 * opacity})`,
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <div style={{ transform: `scale(${scale})`, opacity, textAlign: "center", ...CARD_BACKING_STYLE(width) }}>
        <div
          style={{
            fontFamily: rankFontFamily,
            fontSize: width * 0.15,
            color: "#FF3B30",
            WebkitTextStroke: "5px black",
            textTransform: "uppercase",
            lineHeight: 1,
          }}
        >
          Follow
        </div>
        <div
          style={{
            fontFamily: rankFontFamily,
            fontSize: width * 0.09,
            color: "white",
            WebkitTextStroke: "4px black",
            textTransform: "uppercase",
            marginTop: width * 0.02,
          }}
        >
          for more 👉
        </div>
      </div>
    </div>
  );
};

// How long the hook text holds the card area before song #5's card
// replaces it — long enough to read four or five words.
export const INTRO_HOOK_SECONDS = 2.5;

// Slightly more trailing room than the intro's buffer — the sponsor
// segment introduces an entirely new visual mid-video (unlike the
// intro, which is the first thing seen), so it gets a beat longer to
// register before cutting to song #3.
export const SPONSOR_BUFFER_SECONDS = 0.6;

export function sponsorDurationInSeconds(voSeconds: number): number {
  return voSeconds + SPONSOR_BUFFER_SECONDS;
}

// The hook text (see generate-intro-hook.ts), popped up in the middle of
// the screen for the first INTRO_HOOK_SECONDS of song #5, before #5's card.
const IntroHookBanner: React.FC<{ introText: string }> = ({ introText }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();

  const scale = spring({ frame, fps, config: { damping: 10, stiffness: 160, mass: 0.6 } });
  const opacity = interpolate(frame, [0, 5], [0, 1], { extrapolateRight: "clamp" });

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <div
        style={{
          transform: `scale(${scale})`,
          opacity,
          fontFamily: rankFontFamily,
          fontSize: width * 0.14,
          color: "#FFD700",
          WebkitTextStroke: "6px black",
          textShadow: "0 0 30px rgba(255,215,0,0.6), 0 8px 18px black",
          textAlign: "center",
          lineHeight: 1.0,
          ...CARD_BACKING_STYLE(width),
        }}
      >
        {introText}
      </div>
    </div>
  );
};

// Affiliate sponsor segment (see config/sponsors.ts) — same split-screen
// language as the ranking scenes (recognizable content up top, kinetic B-roll
// below) so it reads as a continuation of the video's visual style
// rather than a jarring ad interruption. "AD" badge is a legal
// requirement (FTC disclosure for affiliate content), not optional
// polish — see generate-ranking-render-metadata.ts's caption disclosure
// for the other half of that.
// How long each asset holds before crossfading to the next — a plain
// static image the whole segment felt flat, so multiple creative assets
// (see config/sponsors.ts's assetStoragePaths) cycle through instead.
const SPONSOR_CYCLE_SECONDS = 2.2;
const SPONSOR_CROSSFADE_SECONDS = 0.35;

const SponsorSegment: React.FC<{
  sponsorName: string;
  sponsorVoSrc: string;
  sponsorAssetUrls?: string[];
  sponsorAssetType?: "video" | "image" | null;
  sponsorBgLoopSrc?: string | null;
}> = ({ sponsorName, sponsorVoSrc, sponsorAssetUrls, sponsorAssetType, sponsorBgLoopSrc }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();

  const scale = spring({ frame, fps, config: { damping: 10, stiffness: 160, mass: 0.6 } });
  const opacity = interpolate(frame, [0, 5], [0, 1], { extrapolateRight: "clamp" });

  const assets = sponsorAssetUrls ?? [];
  const cycleFrames = Math.round(SPONSOR_CYCLE_SECONDS * fps);
  const crossfadeFrames = Math.round(SPONSOR_CROSSFADE_SECONDS * fps);
  const currentIndex = assets.length > 0 ? Math.floor(frame / cycleFrames) % assets.length : 0;
  const nextIndex = assets.length > 0 ? (currentIndex + 1) % assets.length : 0;
  const frameInCycle = frame % cycleFrames;
  const crossfade = interpolate(frameInCycle, [cycleFrames - crossfadeFrames, cycleFrames], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const renderAsset = (url: string, assetOpacity: number) =>
    sponsorAssetType === "video" ? (
      <OffthreadVideo
        src={url}
        muted
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: assetOpacity }}
      />
    ) : (
      <Img
        src={url}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: assetOpacity }}
      />
    );

  return (
    <AbsoluteFill style={{ backgroundColor: "#0a0a0a" }}>
      <Audio src={sponsorVoSrc} />

      {/* Top half — the sponsor's creative assets, crossfading between
          them (a single static image the whole segment felt flat). */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "50%", overflow: "hidden" }}>
        {assets.length > 0 ? (
          <>
            {renderAsset(assets[currentIndex], 1 - crossfade)}
            {assets.length > 1 && crossfade > 0 && renderAsset(assets[nextIndex], crossfade)}
          </>
        ) : (
          <AbsoluteFill style={{ background: "linear-gradient(160deg, #1a1a1a 0%, #050505 100%)" }} />
        )}
        <AbsoluteFill
          style={{ background: "linear-gradient(to bottom, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0.1) 55%, rgba(0,0,0,0.55) 100%)" }}
        />
      </div>

      {/* Bottom half — kinetic B-roll, same pool as the intro's. */}
      <div style={{ position: "absolute", top: "50%", left: 0, right: 0, bottom: 0, overflow: "hidden" }}>
        {sponsorBgLoopSrc ? (
          <OffthreadVideo src={sponsorBgLoopSrc} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : (
          <AbsoluteFill style={{ background: "linear-gradient(200deg, #1a1a1a 0%, #050505 100%)" }} />
        )}
      </div>

      {/* FTC disclosure — always visible, not tied to the pop-in animation. */}
      <div
        style={{
          position: "absolute",
          top: width * 0.04,
          left: width * 0.04,
          backgroundColor: "rgba(0,0,0,0.7)",
          border: "2px solid white",
          borderRadius: 6,
          padding: `${width * 0.012}px ${width * 0.025}px`,
          fontFamily: bodyFontFamily,
          fontWeight: 700,
          fontSize: width * 0.028,
          color: "white",
          letterSpacing: 1,
        }}
      >
        AD
      </div>

      {/* Sponsor name + CTA banner, straddling the seam like IntroHookBanner. */}
      <div
        style={{
          position: "absolute",
          top: "42%",
          left: 0,
          right: 0,
          height: "16%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: "rgba(0,0,0,0.6)",
        }}
      >
        <div
          style={{
            transform: `scale(${scale})`,
            opacity,
            fontFamily: rankFontFamily,
            fontSize: width * 0.06,
            color: "white",
            WebkitTextStroke: "3px black",
            textAlign: "center",
            lineHeight: 1.05,
          }}
        >
          {sponsorName}
        </div>
        <div
          style={{
            opacity,
            fontFamily: bodyFontFamily,
            fontWeight: 700,
            fontSize: width * 0.032,
            color: "#39FF14",
            marginTop: 4,
            textShadow: "0 2px 6px rgba(0,0,0,0.9)",
          }}
        >
          LINK IN BIO 👆
        </div>
      </div>
    </AbsoluteFill>
  );
};

// Cycled per word across the header title — "make it pop" rather than a
// flat white/uppercase treatment.
const HEADER_COLORS = ["#FF3B30", "#34C759", "#FFCC00", "#2E9BFF"];

// Persistent header, shown for the whole video (not a separate intro
// scene) — the video starts immediately on song #5.
const Header: React.FC<{ artistName: string; sourceBadge: string; disclaimer?: string | null }> = ({
  artistName,
  sourceBadge,
  disclaimer,
}) => {
  const { width, height } = useVideoConfig();
  const titleText = sourceBadge ? `${sourceBadge} ${artistName} — Top 5 Songs` : `${artistName} — Top 5 Songs`;
  const words = titleText.split(" ");

  return (
    <div
      style={{
        position: "absolute",
        top: height * 0.07,
        left: width * 0.04,
        right: width * 0.04,
        textAlign: "center",
      }}
    >
      <div
        style={{
          fontFamily: rankFontFamily,
          fontSize: width * 0.08,
          textTransform: "uppercase",
          WebkitTextStroke: "3px black",
          lineHeight: 1.05,
        }}
      >
        {words.map((word, i) => (
          <span key={i} style={{ color: HEADER_COLORS[i % HEADER_COLORS.length] }}>
            {word}
            {i < words.length - 1 ? " " : ""}
          </span>
        ))}
      </div>
      {disclaimer && (
        <div
          style={{
            fontFamily: bodyFontFamily,
            fontWeight: 700,
            fontSize: width * 0.03,
            color: "#efefef",
            marginTop: 6,
            textShadow: "0 2px 4px black",
          }}
        >
          {disclaimer}
        </div>
      )}
    </div>
  );
};

// Bottom of the stack is #5 (where the video starts) and it climbs to #1
// at the top — a "leveling up" progress ladder rather than a plain
// descending list.
const RANKS_TOP_TO_BOTTOM = [1, 2, 3, 4, 5];

// Gamified progress sidebar. Every rank is always visible; a rank's song
// title appears next to its number the moment that song comes on, and
// stays there (not just the currently-active one) — so by the #1
// segment the whole board is filled in. Because each segment
// independently renders this against its own `rank` (and the full
// segments array, to look up already-revealed titles), the state
// transitions happen as an instant snap the moment Series swaps to the
// next segment — the "pattern interrupt" effect — with no
// animation/interpolation needed.
// Where each rank's row sits, as a fraction of the height: #1 just under
// the header, #5 near the bottom, spread over BOTH halves of the screen
// (over the music video and the GTA gameplay alike). Shared with
// NowPlayingCard, which shrinks into the active row when it leaves.
const ROW_FIRST_CENTER = 0.255;
const ROW_STEP = 0.15;
function rowCenter(rank: number): number {
  return ROW_FIRST_CENTER + (rank - 1) * ROW_STEP;
}

const ScoreboardSidebar: React.FC<{
  activeRank: number;
  segments: RankingSegmentData[];
  // The active song's title only lands in its row once its pop-up card
  // has shrunk away, so it reads as the card "dropping into" the list.
  activeTitleVisible: boolean;
}> = ({ activeRank, segments, activeTitleVisible }) => {
  const { width, height } = useVideoConfig();
  const byRank = new Map(segments.map((s) => [s.rank, s]));
  const rowHeight = height * 0.1;

  return (
    <>
      {RANKS_TOP_TO_BOTTOM.map((n) => {
        const isCompleted = n > activeRank;
        const isActive = n === activeRank;
        const isFinal = isActive && n === 1;
        const isRevealed = isCompleted || (isActive && activeTitleVisible);
        const segment = byRank.get(n);

        let color = "rgba(255, 255, 255, 0.7)"; // upcoming
        let glow = "0 4px 10px black";
        if (isCompleted) {
          color = "#b0b0b0";
        } else if (isFinal) {
          color = "#FFD700";
          glow = "0 0 26px #FFD700, 0 0 52px #FFD700";
        } else if (isActive) {
          color = "#00e5ff";
          glow = "0 0 22px #00e5ff, 0 0 44px #00e5ff";
        }

        return (
          <div
            key={n}
            style={{
              position: "absolute",
              left: width * 0.05,
              right: width * 0.05,
              top: height * rowCenter(n) - rowHeight / 2,
              height: rowHeight,
              display: "flex",
              alignItems: "center",
              gap: width * 0.03,
            }}
          >
            <span
              style={{
                fontFamily: rankFontFamily,
                fontSize: width * 0.13,
                color,
                WebkitTextStroke: "5px black",
                textShadow: glow,
                textDecoration: isCompleted ? "line-through" : "none",
                lineHeight: 1,
                flexShrink: 0,
                minWidth: width * 0.13,
              }}
            >
              {n}
            </span>
            {isRevealed && segment && (
              <div
                style={{
                  minWidth: 0,
                  flex: 1,
                  fontFamily: rankFontFamily,
                  fontSize: width * 0.085,
                  textTransform: "uppercase",
                  color: isCompleted ? "#e0e0e0" : "white",
                  WebkitTextStroke: "4px black",
                  textShadow: "0 4px 10px black",
                  lineHeight: 1.05,
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }}
              >
                {segment.songTitle}
              </div>
            )}
            {isRevealed && segment && rowCount(segment.metricLabel) && (
              // Just the number ("450M") — the header already says whether
              // it's views or streams, and the word would crowd the title.
              <span
                style={{
                  flexShrink: 0,
                  fontFamily: rankFontFamily,
                  fontSize: width * 0.075,
                  color: n === 1 ? "#FFD700" : "#39FF14",
                  WebkitTextStroke: "4px black",
                  textShadow: "0 4px 10px black",
                  lineHeight: 1,
                }}
              >
                {rowCount(segment.metricLabel)}
              </span>
            )}
          </div>
        );
      })}
    </>
  );
};

// The compact count without its unit ("450M VIEWS" -> "450M") for the list
// rows; null when there's no number (old Last.fm rankings, personal notes).
function rowCount(label: string | null | undefined): string | null {
  if (!label || !/^\d/.test(label.trim())) return null;
  return compactMetric(label).split(" ")[0];
}

// "503,559,013 views" -> "503M VIEWS". Anything without a number (a
// personal ranking's note) is shown as-is.
function compactMetric(label: string): string {
  const match = label.match(/^([\d,]+)\s*(.*)$/);
  if (!match) return label.toUpperCase();
  const value = Number(match[1].replace(/,/g, ""));
  const unit = match[2].toUpperCase();
  const compact =
    value >= 1e9
      ? `${(value / 1e9).toFixed(1).replace(/\.0$/, "")}B`
      : value >= 1e6
        ? `${Math.round(value / 1e6)}M`
        : value >= 1e3
          ? `${Math.round(value / 1e3)}K`
          : String(value);
  return `${compact} ${unit}`.trim();
}

// Dark rounded panel behind every centred pop-up (song card, hook, follow)
// so it reads over the list and both halves of footage.
function CARD_BACKING_STYLE(width: number): React.CSSProperties {
  return {
    backgroundColor: "rgba(0,0,0,0.72)",
    borderRadius: width * 0.05,
    padding: `${width * 0.04}px ${width * 0.06}px`,
    maxWidth: width * 0.9,
    boxShadow: "0 12px 40px rgba(0,0,0,0.6)",
  };
}

// How long a song's pop-up card holds the centre of the screen, then how
// long it takes to shrink down into its row.
export const CARD_HOLD_SECONDS = 1.6;
export const CARD_EXIT_SECONDS = 0.35;

// The current song, popped up in the middle of the whole screen: a giant
// rank number, the song title and its view/stream count. After
// CARD_HOLD_SECONDS it shrinks and slides into its row on the list.
const MYSTERY_TITLE = "???";

const NowPlayingCard: React.FC<{ rank: number; songTitle: string; metricLabel: string | null; frame: number }> = ({
  rank,
  songTitle,
  metricLabel,
  frame,
}) => {
  const { fps, width, height } = useVideoConfig();
  const holdFrames = Math.round(CARD_HOLD_SECONDS * fps);
  const exitFrames = Math.round(CARD_EXIT_SECONDS * fps);
  if (frame >= holdFrames + exitFrames) return null;

  const popIn = spring({ frame, fps, config: { damping: 11, stiffness: 170, mass: 0.6 } });
  const exit = interpolate(frame, [holdFrames, holdFrames + exitFrames], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const scale = popIn * (1 - 0.75 * exit);
  const translateY = exit * (rowCenter(rank) - 0.5) * height;
  const opacity = 1 - exit;
  const isFinal = rank === 1;
  const rankColor = isFinal ? "#FFD700" : "#00e5ff";

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          transform: `translateY(${translateY}px) scale(${scale})`,
          opacity,
          border: `6px solid ${rankColor}`,
          ...CARD_BACKING_STYLE(width),
        }}
      >
        <div
          style={{
            fontFamily: rankFontFamily,
            fontSize: width * 0.28,
            lineHeight: 0.95,
            color: rankColor,
            WebkitTextStroke: "8px black",
            textShadow: `0 0 40px ${rankColor}, 0 8px 18px black`,
          }}
        >
          #{rank}
        </div>
        <div
          style={{
            fontFamily: rankFontFamily,
            fontSize: width * (songTitle.length > 22 ? 0.095 : 0.12),
            lineHeight: 1.02,
            color: "white",
            textTransform: "uppercase",
            WebkitTextStroke: "5px black",
            textShadow: "0 6px 14px black",
            marginTop: height * 0.01,
            display: "-webkit-box",
            WebkitLineClamp: 3,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {songTitle}
        </div>
        {metricLabel && (
          <div
            style={{
              fontFamily: rankFontFamily,
              fontSize: width * 0.075,
              color: isFinal ? "#FFD700" : "#39FF14",
              WebkitTextStroke: "4px black",
              textShadow: "0 5px 12px black",
              marginTop: height * 0.012,
            }}
          >
            {compactMetric(metricLabel)}
          </div>
        )}
        {songTitle === MYSTERY_TITLE && (
          <div
            style={{
              fontFamily: rankFontFamily,
              fontSize: width * 0.07,
              color: "white",
              WebkitTextStroke: "4px black",
              textShadow: "0 5px 12px black",
              marginTop: height * 0.012,
            }}
          >
            COMMENT YOUR GUESS 👇
          </div>
        )}
      </div>
    </div>
  );
};

const RankingSegment: React.FC<
  RankingSegmentData & {
    artistName: string;
    sourceBadge: string;
    disclaimer?: string | null;
    holdLastFrame: boolean;
    allSegments: RankingSegmentData[];
    // Rank 5 only — its audio is already playing via the continuous
    // cross-fade Audio element at the RankingCountdown level (see
    // FIRST_SONG_CONTINUOUS_AUDIO below), so its own embedded video
    // audio is muted here to avoid doubling up.
    muted?: boolean;
    // Rank 5 only: the intro hook text holds the card's spot first.
    cardDelayFrames?: number;
  }
> = ({
  videoSrc,
  rank,
  songTitle,
  metricLabel,
  durationInSeconds,
  artistName,
  sourceBadge,
  disclaimer,
  holdLastFrame,
  allSegments,
  muted,
  cardDelayFrames = 0,
}) => {
  const { fps } = useVideoConfig();
  const frame = useCurrentFrame();
  const clipDurationInFrames = Math.round(durationInSeconds * fps);

  const video = (
    <OffthreadVideo src={videoSrc} muted={muted} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
  );

  // #2's segment runs a bit longer than usual specifically to host the
  // follow-popup overlay on top of its own still-playing clip (see
  // FOLLOW_POPUP_SECONDS's comment) — no separate silent scene, no cut.
  const followPopupFrames = Math.round(FOLLOW_POPUP_SECONDS * fps);
  const popupLocalFrame = frame - (clipDurationInFrames - followPopupFrames);
  const showFollowPopup = rank === 2 && popupLocalFrame >= 0;

  // The active title lands in its row halfway through the card's exit.
  const titleLandsAt =
    cardDelayFrames + Math.round(CARD_HOLD_SECONDS * fps) + Math.round((CARD_EXIT_SECONDS * fps) / 2);
  const activeTitleVisible = frame >= titleLandsAt;

  // Music video in the top half; the bottom half is the GTA gameplay layer
  // RankingCountdown runs under the whole video. The list and pop-ups sit
  // over both.
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "50%", overflow: "hidden", backgroundColor: "black" }}>
        {holdLastFrame ? (
          <Freeze frame={clipDurationInFrames - 1} active={frame >= clipDurationInFrames}>
            {video}
          </Freeze>
        ) : (
          video
        )}
        {/* Scrim so the header and scoreboard stay readable over bright footage */}
        <AbsoluteFill
          style={{
            background: "linear-gradient(to bottom, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0.45) 45%, rgba(0,0,0,0.55) 100%)",
          }}
        />
      </div>
      {/* Lighter scrim over the gameplay so rows 3-5 stay readable on it */}
      <div
        style={{
          position: "absolute",
          top: "50%",
          left: 0,
          right: 0,
          bottom: 0,
          background: "linear-gradient(to bottom, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0.3) 60%, rgba(0,0,0,0.45) 100%)",
        }}
      />

      <Header artistName={artistName} sourceBadge={sourceBadge} disclaimer={disclaimer} />
      <ScoreboardSidebar activeRank={rank} segments={allSegments} activeTitleVisible={activeTitleVisible} />

      {frame >= cardDelayFrames && !showFollowPopup && (
        <NowPlayingCard rank={rank} songTitle={songTitle} metricLabel={metricLabel} frame={frame - cardDelayFrames} />
      )}

      {showFollowPopup && <FollowPopup frame={popupLocalFrame} />}
    </AbsoluteFill>
  );
};

export const RankingCountdown: React.FC<RankingCountdownProps> = ({
  artistName,
  sourceBadge,
  disclaimer,
  introText,
  gameplayLoopSrc,
  gameplayLoopSeconds,
  segments: rawSegments,
  sponsorName,
  sponsorVoSrc,
  sponsorVoDurationSeconds,
  sponsorAssetUrls,
  sponsorAssetType,
  sponsorBgLoopSrc,
  mysteryNumberOne,
}) => {
  const { fps } = useVideoConfig();
  const segments = mysteryNumberOne
    ? rawSegments.map((s) => (s.rank === 1 ? { ...s, songTitle: MYSTERY_TITLE } : s))
    : rawSegments;

  // The video opens straight on song #5 at full volume; the hook is text
  // only, and #5's card waits until the hook is off screen.
  const hookFrames = introText ? Math.round(INTRO_HOOK_SECONDS * fps) : 0;

  const songSequences = segments.map((segment, index) => {
    const isLast = index === segments.length - 1;
    const durationInFrames = Math.round(segmentDurationInSeconds(segment) * fps) + (isLast ? 15 : 0);
    return (
      <Series.Sequence key={segment.rank} durationInFrames={durationInFrames}>
        <RankingSegment
          {...segment}
          artistName={artistName}
          sourceBadge={sourceBadge}
          disclaimer={disclaimer}
          holdLastFrame={isLast}
          allSegments={segments}
          cardDelayFrames={index === 0 ? hookFrames : 0}
        />
      </Series.Sequence>
    );
  });

  // Inserted after song #4 (index 2, i.e. after segments[0]=#5 and
  // segments[1]=#4, before segments[2]=#3) — early enough to catch
  // viewers before the drop-off point, without interrupting the #3->#1
  // climax. render-ranking-videos.ts is responsible for shrinking #3's
  // own duration to compensate, keeping the total in TikTok's 61-65s
  // target even with this segment included.
  if (sponsorName && sponsorVoSrc) {
    const sponsorFrames = Math.round(sponsorDurationInSeconds(sponsorVoDurationSeconds ?? 0) * fps);
    songSequences.splice(
      2,
      0,
      <Series.Sequence key="sponsor" durationInFrames={sponsorFrames}>
        <SponsorSegment
          sponsorName={sponsorName}
          sponsorVoSrc={sponsorVoSrc}
          sponsorAssetUrls={sponsorAssetUrls}
          sponsorAssetType={sponsorAssetType}
          sponsorBgLoopSrc={sponsorBgLoopSrc}
        />
      </Series.Sequence>
    );
  }

  const gameplayLoopFrames = Math.max(1, Math.round((gameplayLoopSeconds ?? 0) * fps));

  return (
    <AbsoluteFill style={{ backgroundColor: "#0a0a0a" }}>
      {/* GTA gameplay in the bottom half for the whole video. One element
          outside the Series so it plays continuously instead of restarting
          at every scene cut; every scene above only paints the top half
          (plus overlays that straddle the seam). */}
      <div style={{ position: "absolute", top: "50%", left: 0, right: 0, bottom: 0, overflow: "hidden" }}>
        {gameplayLoopSrc && gameplayLoopSeconds ? (
          <Loop durationInFrames={gameplayLoopFrames}>
            <OffthreadVideo src={gameplayLoopSrc} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          </Loop>
        ) : (
          <AbsoluteFill style={{ background: "linear-gradient(200deg, #1a1a1a 0%, #050505 100%)" }} />
        )}
      </div>

      <Series>
        {songSequences}
      </Series>
      {hookFrames > 0 && (
        <Sequence from={0} durationInFrames={hookFrames}>
          <IntroHookBanner introText={introText!} />
        </Sequence>
      )}
    </AbsoluteFill>
  );
};
