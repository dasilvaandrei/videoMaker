// YouTube thumbnail: the video's own last frame (the full top-5 list, with
// "???" at #1 on mystery videos) plus a big guess banner over the bottom
// rows. Rendered as a still by render.ts's renderThumbnail at publish time.

import React from "react";
import { AbsoluteFill, Img, useVideoConfig } from "remotion";
import { loadFont as loadRankFont } from "@remotion/google-fonts/Anton";

const { fontFamily: rankFontFamily } = loadRankFont();

// A type (not an interface) so Remotion's <Composition> accepts it.
export type RankingThumbnailProps = {
  // The last frame of the rendered video, as a data: or http(s) URL.
  frameSrc: string;
  // e.g. "CAN YOU GUESS #1? 🤔"; null shows the frame alone.
  bannerText: string | null;
};

export const RankingThumbnail: React.FC<RankingThumbnailProps> = ({ frameSrc, bannerText }) => {
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill style={{ backgroundColor: "black" }}>
      {frameSrc && <Img src={frameSrc} style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
      {bannerText && (
        <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: height * 0.07 }}>
          <div
            style={{
              fontFamily: rankFontFamily,
              fontSize: width * 0.13,
              lineHeight: 1,
              color: "#FFD700",
              textAlign: "center",
              WebkitTextStroke: "7px black",
              textShadow: "0 8px 20px black",
              backgroundColor: "black",
              border: "8px solid #FFD700",
              borderRadius: width * 0.05,
              padding: `${height * 0.025}px ${width * 0.05}px`,
              maxWidth: width * 0.92,
              transform: "rotate(-3deg)",
            }}
          >
            {bannerText}
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
