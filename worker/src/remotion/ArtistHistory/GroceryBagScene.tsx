// Scene 1 of the Bad Bunny artist-history test: "2016. A grocery bagger
// uploads a song called 'Diles' to SoundCloud." Drawn with sketchKit.tsx.

import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { ACCENT, ACCENT_LINE, Drawing, HandText, PENCIL, SHADE, SceneFrame, fine, gen, outline, s, shaded, type Stroke, type Text } from "./sketchKit.js";

export const GROCERY_BAG_FRAMES = 195;

// Draw order = time order. Frames are at 30fps.
const STROKES: Stroke[] = [
  // Checkout counter + conveyor belt
  s(gen.rectangle(60, 1110, 960, 160, shaded(11, { hachureGap: 22 })), 14, 40),
  s(gen.line(60, 1140, 1020, 1140, outline(12)), 36, 44),
  ...[0, 1, 2, 3, 4, 5].map((i) =>
    s(gen.line(110 + i * 150, 1116, 150 + i * 150, 1136, outline(13 + i, { strokeWidth: 2.5 })), 40 + i * 1.5, 46 + i * 1.5)
  ),

  // Benito — head and face
  s(gen.path("M352 655 C350 590 490 590 490 655 L487 705 C483 765 455 792 420 794 C385 792 357 765 353 705 Z", fine(21, { strokeWidth: 4 })), 40, 50),
  s(gen.path("M353 676 C334 670 332 714 352 722", fine(22)), 50, 52),
  s(gen.path("M487 676 C506 670 508 714 488 722", fine(23)), 51, 53),
  s(
    gen.path(
      "M346 668 C336 600 372 566 420 564 C470 566 506 600 494 668 C486 636 470 618 452 614 C432 628 402 628 382 614 C366 622 352 642 346 668 Z",
      fine(24, { fill: PENCIL, fillStyle: "hachure", hachureGap: 6, fillWeight: 2, hachureAngle: 70 })
    ),
    52,
    62
  ),
  s(gen.path("M376 668 Q391 659 406 664", fine(25, { strokeWidth: 5 })), 62, 64),
  s(gen.path("M434 664 Q449 659 464 668", fine(26, { strokeWidth: 5 })), 63, 65),
  s(gen.ellipse(392, 687, 26, 13, fine(27)), 64, 66),
  s(gen.ellipse(448, 687, 26, 13, fine(28)), 65, 67),
  s(gen.circle(393, 688, 8, fine(29, { fill: PENCIL, fillStyle: "solid" })), 66, 67),
  s(gen.circle(449, 688, 8, fine(30, { fill: PENCIL, fillStyle: "solid" })), 66, 67),
  s(gen.path("M421 694 L412 726 Q420 732 430 726", fine(31)), 67, 69),
  s(gen.path("M398 752 Q420 764 442 752", fine(32, { strokeWidth: 3.5 })), 69, 71),
  // Shading down the right cheek and under the chin
  ...[0, 1, 2, 3, 4].map((i) =>
    s(gen.line(468 + i * 3, 712 + i * 14, 478 + i * 2, 730 + i * 14, fine(33 + i, { strokeWidth: 2 })), 71 + i * 0.5, 72 + i * 0.5)
  ),
  // Earbuds
  s(gen.circle(351, 712, 16, fine(38, { fill: PENCIL, fillStyle: "solid" })), 72, 73),
  s(gen.circle(489, 712, 16, fine(39, { fill: PENCIL, fillStyle: "solid" })), 72, 73),

  // Neck, T-shirt, collar
  s(gen.line(402, 790, 400, 822, fine(40)), 73, 74),
  s(gen.line(438, 790, 440, 822, fine(41)), 73, 74),
  s(
    gen.path(
      "M400 818 C360 824 318 832 292 852 L272 1110 L568 1110 L548 852 C522 832 480 824 440 818",
      outline(42, { fill: SHADE, fillStyle: "hachure", hachureGap: 24, fillWeight: 1.2, hachureAngle: -41 })
    ),
    74,
    84
  ),
  s(gen.path("M400 818 Q420 840 440 818", fine(43)), 84, 85),

  // Supermarket apron: bib, straps, pocket, name tag
  s(
    gen.path(
      "M332 884 L508 884 L528 1110 L312 1110 Z",
      outline(44, { fill: SHADE, fillStyle: "hachure", hachureGap: 12, fillWeight: 1.4, hachureAngle: 48 })
    ),
    85,
    93
  ),
  s(gen.line(346, 884, 398, 822, fine(45)), 93, 94),
  s(gen.line(494, 884, 442, 822, fine(46)), 93, 94),
  s(gen.rectangle(370, 990, 100, 62, fine(47)), 94, 96),
  s(gen.rectangle(434, 894, 104, 42, fine(48, { strokeWidth: 2.5 })), 96, 98),

  // Right arm (sleeve, forearm, hand reaching into the bag)
  s(gen.path("M548 852 C568 870 580 890 584 905", outline(51)), 96, 97),
  s(gen.path("M540 900 L584 905", fine(52)), 97, 98),
  s(gen.path("M584 905 C605 925 630 938 680 938", outline(53)), 98, 100),
  s(gen.path("M542 902 C565 945 600 968 680 972", outline(54)), 98, 100),
  s(gen.path("M680 936 C702 930 718 944 715 958 C712 974 696 980 680 972", fine(55, { strokeWidth: 3.5 })), 100, 102),
  s(gen.line(688, 942, 708, 944, fine(56, { strokeWidth: 2 })), 102, 103),
  s(gen.line(690, 954, 712, 955, fine(57, { strokeWidth: 2 })), 102, 103),
  s(gen.line(688, 966, 706, 967, fine(58, { strokeWidth: 2 })), 103, 104),

  // Grocery bag with a baguette and a milk carton
  s(gen.rectangle(790, 790, 82, 110, outline(61)), 100, 104),
  s(gen.polygon([[790, 790], [831, 750], [872, 790]], outline(62)), 103, 105),
  s(gen.ellipse(720, 820, 58, 190, shaded(63, { hachureGap: 12, hachureAngle: 60 })), 104, 108),
  s(gen.polygon([[640, 880], [920, 880], [945, 1110], [615, 1110]], shaded(64, { hachureGap: 18, hachureAngle: 50 })), 107, 118),
  s(
    gen.linearPath(
      [[640, 880], [663, 900], [686, 880], [709, 900], [732, 880], [755, 900], [778, 880], [801, 900], [824, 880], [847, 900], [870, 880], [893, 900], [920, 880]],
      outline(65, { strokeWidth: 3 })
    ),
    117,
    121
  ),

  // Left arm (sleeve, forearm) holding the phone out to the side
  s(gen.path("M292 852 C276 872 266 894 262 910", outline(71)), 108, 109),
  s(gen.path("M300 904 L262 910", fine(72)), 109, 110),
  s(gen.path("M262 910 C252 960 240 1010 222 1068", outline(73)), 110, 112),
  s(gen.path("M298 906 C290 960 276 1020 256 1076", outline(74)), 110, 112),
  s(gen.rectangle(140, 880, 120, 210, outline(75, { strokeWidth: 4.5 })), 112, 118),
  s(gen.rectangle(154, 898, 92, 170, fine(76, { strokeWidth: 2 })), 117, 120),
  // Hand wrapped round the bottom of the phone, fingers across the front
  s(gen.path("M150 1062 C138 1096 168 1118 206 1114 C240 1110 262 1092 258 1066", fine(77, { strokeWidth: 3.5 })), 120, 122),
  s(gen.line(146, 1062, 186, 1058, fine(78, { strokeWidth: 2.5 })), 122, 123),
  s(gen.line(144, 1078, 190, 1074, fine(79, { strokeWidth: 2.5 })), 122, 123),
  s(gen.line(148, 1093, 192, 1090, fine(80, { strokeWidth: 2.5 })), 123, 124),

  // Earbud wires from his ears down to the phone
  s(gen.curve([[351, 720], [318, 800], [250, 860], [190, 896]], fine(81, { strokeWidth: 2 })), 124, 129),
  s(gen.curve([[489, 720], [470, 805], [300, 852], [212, 896]], fine(82, { strokeWidth: 2 })), 125, 130),

  // Upload icon on the phone: cloud + arrow + empty progress bar
  s(gen.path("M165 985 a20 20 0 0 1 14 -36 a27 27 0 0 1 50 -6 a20 20 0 0 1 8 42 z", fine(91, { strokeWidth: 2.5 })), 128, 133),
  s(gen.line(200, 1010, 200, 958, fine(92)), 132, 134),
  s(gen.linearPath([[186, 974], [200, 956], [214, 974]], fine(93)), 133, 135),
  s(gen.rectangle(160, 1030, 80, 16, fine(94, { strokeWidth: 2 })), 135, 138),

  // Arrow from the "Diles" label down to the phone
  s(gen.curve([[130, 850], [150, 868], [165, 885]], fine(95, { strokeWidth: 2.5, stroke: ACCENT_LINE })), 144, 147),
  s(gen.linearPath([[150, 884], [167, 888], [166, 870]], fine(96, { strokeWidth: 2.5, stroke: ACCENT_LINE })), 147, 149),
];

const TEXTS: Text[] = [
  { text: "2016 — Vega Baja, Puerto Rico", x: 100, y: 250, size: 76, start: 2, end: 26, rotate: -2 },
  { text: "BENITO", x: 446, y: 893, size: 27, start: 98, end: 103 },
  { text: "“Diles”", x: 40, y: 775, size: 64, start: 138, end: 146, color: ACCENT, rotate: -6 },
  { text: "Bagging groceries by day...", x: 110, y: 1420, size: 80, start: 140, end: 158, rotate: -1 },
  { text: "...uploading songs by night.", x: 150, y: 1525, size: 80, start: 158, end: 176, rotate: -1 },
];

export const GroceryBagScene: React.FC<{ totalFrames: number }> = ({ totalFrames }) => {
  const frame = useCurrentFrame();
  const uploadFill = interpolate(frame, [138, 172], [0, 76], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <SceneFrame frame={frame} totalFrames={totalFrames}>
      <Drawing strokes={STROKES} frame={frame}>
        {/* Upload progress bar filling — the one pop of colour */}
        {uploadFill > 0 && <rect x={162} y={1032} width={uploadFill} height={12} fill={ACCENT} opacity={0.9} />}
      </Drawing>
      {TEXTS.map((t, i) => (
        <HandText key={i} {...t} frame={frame} />
      ))}
    </SceneFrame>
  );
};
