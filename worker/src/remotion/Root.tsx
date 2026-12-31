// Registers one composition per aspect ratio the platforms need — 9:16
// (TikTok/Reels/Shorts, the primary target), 1:1, and 16:9 — all backed
// by the same RankingCountdown component. Duration is just the 5
// segments' clip lengths (the video starts immediately on song #5, no
// separate intro scene), plus a bit of extra trailing freeze on the
// final (#1) segment only, for a clean YouTube auto-thumbnail.

import type { CalculateMetadataFunction } from "remotion";
import { Composition, Folder } from "remotion";
import {
  RankingCountdown,
  segmentDurationInSeconds,
  sponsorDurationInSeconds,
  type RankingCountdownProps,
} from "./RankingCountdown.js";
import { ChannelIcon } from "./ChannelIcon.js";
import { ChannelBanner } from "./ChannelBanner.js";
import { BAD_BUNNY_TEST_FRAMES, BadBunnyTest } from "./ArtistHistory/BadBunnyTest.js";
import { RobloxShort, robloxShortFrames, type RobloxShortProps } from "./RobloxShort/RobloxShort.js";
import { RobloxThumb, type RobloxThumbProps } from "./RobloxShort/RobloxThumb.js";
import { badBunnyRoblox } from "./RobloxShort/badBunny.js";
import { theWeekndRoblox } from "./RobloxShort/theWeeknd.js";
import {
  LongForm,
  LongFormCatalogSheet,
  LongFormPaper,
  LongFormThumbnail,
  layoutLongForm,
  type LongFormProps,
  type LongFormThumbnailProps,
} from "./LongForm/LongForm.js";
import { PROP_NAMES } from "./LongForm/catalog.js";
import { LongFormThumbVariant, type LongFormThumbVariantProps } from "./LongForm/Thumbnails.js";

// Studio preview for the long-form composition (no audio files needed).
const longFormDemo: LongFormProps = {
  artist: "Bad Bunny",
  scenes: [
    {
      heading: "San Juan, 2016",
      voSeconds: 9,
      elements: [
        { type: "store", text: "SUPERMARKET", x: 0.3, y: 0.86, scale: 1.2 },
        { type: "person", x: 0.62, y: 0.88, skin: "tan", hair: "short", shirt: "red", holding: "grocerybag", expression: "happy", label: "Benito" },
        { type: "bubble", text: "Paper or plastic?", x: 0.8, y: 0.3, to: [0.66, 0.44] },
        { type: "phone", x: 0.88, y: 0.86, scale: 0.8 },
      ],
    },
    {
      heading: "SoundCloud",
      voSeconds: 8,
      elements: [
        { type: "laptop", x: 0.35, y: 0.82 },
        { type: "person", x: 0.6, y: 0.88, skin: "tan", hair: "short", shirt: "black", outfit: "hoodie", accessory: "headphones", pose: "cheer", expression: "laugh" },
        { type: "arrow", from: [0.42, 0.5], to: [0.75, 0.3] },
        { type: "text", text: "1,000,000 plays", x: 0.8, y: 0.22, size: 64, color: "red" },
      ],
    },
  ],
};

const thumbnailDemo: LongFormThumbnailProps = {
  artist: "Bad Bunny",
  hook: "FROM BAGGING GROCERIES TO #1",
  person: { skin: "tan", hair: "short", shirt: "red", accessory: "sunglasses", expression: "cool", holding: "microphone" },
};

const thumbVariantDemo: LongFormThumbVariantProps = {
  variant: "split",
  artist: "Bad Bunny",
  person: { skin: "tan", hair: "buzz", beard: "stubble", shirt: "teal", accessory: "sunglasses", expression: "cool", holding: "microphone" },
  beforePerson: { skin: "tan", hair: "buzz", beard: "stubble", shirt: "teal", expression: "neutral" },
  beforeProp: "grocerybag",
  beforeYear: "2016",
  beforeLabel: "GROCERY BAGGER",
  afterYear: "2026",
  afterLabel: "SUPER BOWL",
  stat: "128M WATCHED",
};

const FPS = 30;

// Extra hold on the last frame after the final clip ends. YouTube Shorts
// auto-picks its thumbnail from the video itself (no custom-thumbnail
// upload path via the Data API) — a deliberate freeze on a strong #1
// frame means whatever it grabs near the end looks intentional, not
// mid-motion blur. See RankingCountdown.tsx for where the freeze is
// applied.
const FREEZE_FRAMES = 15;

type Props = RankingCountdownProps;

// Note: rank 2's segment.durationInSeconds already includes
// FOLLOW_POPUP_SECONDS (set by render-ranking-videos.ts) — the popup
// overlays on top of #2's own extended clip rather than adding a
// separate scene, so no extra accounting is needed here.
const calculateMetadata: CalculateMetadataFunction<Props> = async ({ props }) => {
  const segmentFrames = props.segments.reduce((sum, segment, index) => {
    const isLast = index === props.segments.length - 1;
    return sum + Math.round(segmentDurationInSeconds(segment) * FPS) + (isLast ? FREEZE_FRAMES : 0);
  }, 0);
  const sponsorFrames =
    props.sponsorName && props.sponsorVoSrc
      ? Math.round(sponsorDurationInSeconds(props.sponsorVoDurationSeconds ?? 0) * FPS)
      : 0;
  return {
    durationInFrames: Math.max(1, segmentFrames + sponsorFrames),
  };
};

const defaultProps: Props = {
  artistName: "Artist Name",
  sourceBadge: "LAST.FM",
  // Kept in sync with generate-ranking-render-metadata.ts's FEATURE_DISCLAIMER
  // — this used to say something different ("...— features not included")
  // and, because render-ranking-videos.ts was passing `undefined` (dropped
  // during JSON serialization, which makes Remotion fall back to this
  // exact default) instead of `null` for personal rankings, that stale
  // text was leaking onto real personal-ranking videos. Fixed at the
  // source now, but keeping this accurate too so a Studio preview never
  // shows something the real pipeline wouldn't.
  disclaimer: "Primary artist credit only",
  introText: "THE NUMBERS DON'T LIE 📊",
  gameplayLoopSrc: null,
  gameplayLoopSeconds: null,
  sponsorName: null,
  sponsorAffiliateUrl: null,
  sponsorVoSrc: null,
  sponsorVoDurationSeconds: null,
  sponsorAssetUrls: [],
  sponsorAssetType: null,
  sponsorBgLoopSrc: null,
  segments: [5, 4, 3, 2, 1].map((rank) => ({
    videoSrc: "",
    rank,
    songTitle: `Song #${rank}`,
    metricLabel: null,
    durationInSeconds: 7.5,
  })),
};

export const RemotionRoot: React.FC = () => {
  return (
    <Folder name="RankingCountdown">
      <Composition
        id="RankingCountdown-9x16"
        component={RankingCountdown}
        fps={FPS}
        width={1080}
        height={1920}
        durationInFrames={FPS * 30}
        defaultProps={defaultProps}
        calculateMetadata={calculateMetadata}
      />
      <Composition
        id="RankingCountdown-1x1"
        component={RankingCountdown}
        fps={FPS}
        width={1080}
        height={1080}
        durationInFrames={FPS * 30}
        defaultProps={defaultProps}
        calculateMetadata={calculateMetadata}
      />
      <Composition
        id="RankingCountdown-16x9"
        component={RankingCountdown}
        fps={FPS}
        width={1920}
        height={1080}
        durationInFrames={FPS * 30}
        defaultProps={defaultProps}
        calculateMetadata={calculateMetadata}
      />
      <Composition
        id="ChannelIcon"
        component={ChannelIcon}
        fps={FPS}
        width={800}
        height={800}
        durationInFrames={1}
      />
      <Composition
        id="ChannelBanner"
        component={ChannelBanner}
        fps={FPS}
        width={2560}
        height={1440}
        durationInFrames={1}
      />
      <Composition
        id="ArtistHistory-BadBunnyTest"
        component={BadBunnyTest}
        fps={FPS}
        width={1080}
        height={1920}
        durationInFrames={BAD_BUNNY_TEST_FRAMES}
      />
      <Composition
        id="RobloxThumb"
        component={RobloxThumb}
        fps={30}
        width={1080}
        height={1920}
        durationInFrames={1}
        defaultProps={{ before: "", after: "", beforeFace: [0.5, 0.45, 0.08], afterFace: [0.5, 0.47, 0.05], hook: "HOOK", name: "???" } satisfies RobloxThumbProps}
      />
      <Composition
        id="RobloxShort-BadBunny"
        component={RobloxShort}
        fps={FPS}
        width={1080}
        height={1920}
        durationInFrames={robloxShortFrames(badBunnyRoblox)}
        defaultProps={badBunnyRoblox}
      />
      <Composition
        id="RobloxShort-TheWeeknd"
        component={RobloxShort}
        fps={FPS}
        width={1080}
        height={1920}
        durationInFrames={robloxShortFrames(theWeekndRoblox)}
        defaultProps={theWeekndRoblox}
      />
      {/* Generic one for the automated pipeline (publish-roblox-short.ts):
          everything comes in as inputProps, length follows the props. */}
      <Composition
        id="RobloxShort"
        component={RobloxShort}
        fps={FPS}
        width={1080}
        height={1920}
        durationInFrames={robloxShortFrames(theWeekndRoblox)}
        defaultProps={theWeekndRoblox}
        calculateMetadata={({ props }: { props: RobloxShortProps }) => ({ durationInFrames: robloxShortFrames(props) })}
      />
      <Composition
        id="LongForm"
        component={LongForm}
        fps={FPS}
        width={1920}
        height={1080}
        durationInFrames={layoutLongForm(longFormDemo).total}
        defaultProps={longFormDemo}
        calculateMetadata={({ props }: { props: LongFormProps }) => ({ durationInFrames: layoutLongForm(props).total })}
      />
      <Composition id="LongFormThumbnail" component={LongFormThumbnail} fps={FPS} width={1280} height={720} durationInFrames={1} defaultProps={thumbnailDemo} />
      <Composition id="LongFormThumbVariant" component={LongFormThumbVariant} fps={FPS} width={1280} height={720} durationInFrames={1} defaultProps={thumbVariantDemo} />
      <Composition id="LongFormPaper" component={LongFormPaper} fps={FPS} width={1920} height={1080} durationInFrames={1} />
      <Composition
        id="LongFormCatalog"
        component={LongFormCatalogSheet}
        fps={FPS}
        width={1920}
        height={1080}
        durationInFrames={1}
        defaultProps={{ names: ["person", ...PROP_NAMES.slice(0, 31)] }}
      />
      <Composition
        id="LongFormCatalog2"
        component={LongFormCatalogSheet}
        fps={FPS}
        width={1920}
        height={1080}
        durationInFrames={1}
        defaultProps={{ names: PROP_NAMES.slice(31) }}
      />
    </Folder>
  );
};
