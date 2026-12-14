// Loaf Achieved — a flour-dusted robot's first sourdough.
//
// One warm frame, no caption: a tiny earnest kitchen robot, apron and
// face white with flour from a battle it clearly lost, hoists its first
// sourdough overhead with both arms. The loaf is hilariously lopsided —
// one proud dome, one side sagging off the board like a playground
// slide. One glowing eye squints with pride; the other is squeezed shut
// in pure triumph. The face hopes; the loaf confesses.
//
// Drawn entirely in code on a 1024x1024 canvas: gradients, soft shadows,
// flour splats and speckles, a glowing eye, a scored crust. Node's
// standard library only (zlib for the PNG data), no network, no clock,
// and the only "randomness" is a seeded generator with a fixed seed, so
// two runs produce byte-identical output. Shapes render at double size
// and are averaged down, which softens every edge.

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const SIZE = 1024;
const SS = 2; // supersampling, averaged away at the end
const W = SIZE * SS;

// --- palette: a warm kitchen at golden hour --------------------------
const INK = [74, 44, 34]; // soft cocoa outline, never pure black
const WALL_TOP = [250, 214, 165];
const WALL_LOW = [244, 178, 128];
const GLOW = [255, 240, 200];
const WOOD = [176, 110, 62];
const WOOD_DARK = [138, 80, 42];
const WOOD_LIGHT = [205, 142, 84];
const TEAL = [64, 150, 148]; // robot enamel
const TEAL_DARK = [42, 110, 112];
const TEAL_LIGHT = [128, 196, 188];
const CREAM = [255, 246, 226];
const APRON = [252, 240, 218];
const APRON_SHADE = [232, 208, 176];
const SCREEN = [34, 52, 58]; // the robot's face screen
const EYE = [255, 196, 84]; // glowing amber
const EYE_CORE = [255, 240, 190];
const BLUSH = [246, 150, 130];
const ORANGE = [240, 128, 64];
const RED = [205, 84, 66];
const CRUST_TOP = [232, 168, 92];
const CRUST = [205, 126, 58];
const CRUST_DARK = [160, 88, 40];
const SCORE = [250, 228, 182]; // pale slash where the crust opened
const FLOUR = [255, 252, 244];
const SACK = [238, 220, 188];
const SACK_SHADE = [210, 186, 146];
const LEAF = [110, 166, 96];

// --- tiny rasteriser with alpha blending -----------------------------
const px = new Uint8Array(W * W * 3);

function mix(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function put(x, y, c, alpha = 1) {
  if (x < 0 || y < 0 || x >= W || y >= W) return;
  const i = (y * W + x) * 3;
  if (alpha >= 1) {
    px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
  } else if (alpha > 0) {
    px[i] = Math.round(px[i] * (1 - alpha) + c[0] * alpha);
    px[i + 1] = Math.round(px[i + 1] * (1 - alpha) + c[1] * alpha);
    px[i + 2] = Math.round(px[i + 2] * (1 - alpha) + c[2] * alpha);
  }
}

// Coordinates are in final 1024 space; scaling happens here. `paint` is
// either a colour or a function (x, y) => colour for gradients, and may
// return [r, g, b, alpha] to fade an edge.
function eachPixel(x0, y0, x1, y1, test, paint) {
  const ax = Math.max(0, Math.floor(x0 * SS));
  const bx = Math.min(W - 1, Math.ceil(x1 * SS));
  const ay = Math.max(0, Math.floor(y0 * SS));
  const by = Math.min(W - 1, Math.ceil(y1 * SS));
  const isFn = typeof paint === "function";
  for (let y = ay; y <= by; y++) {
    for (let x = ax; x <= bx; x++) {
      const qx = x / SS, qy = y / SS;
      if (!test(qx, qy)) continue;
      const c = isFn ? paint(qx, qy) : paint;
      put(x, y, c, c.length > 3 ? c[3] : 1);
    }
  }
}

function rect(x, y, w, h, paint) {
  eachPixel(x, y, x + w, y + h,
    (qx, qy) => qx >= x && qx < x + w && qy >= y && qy < y + h, paint);
}

function ellipse(cx, cy, rx, ry, paint) {
  eachPixel(cx - rx, cy - ry, cx + rx, cy + ry, (qx, qy) => {
    const dx = (qx - cx) / rx, dy = (qy - cy) / ry;
    return dx * dx + dy * dy <= 1;
  }, paint);
}

function circle(cx, cy, r, paint) { ellipse(cx, cy, r, r, paint); }

// Rounded rectangle, the workhorse for robot parts and furniture.
function rrect(x, y, w, h, r, paint) {
  eachPixel(x, y, x + w, y + h, (qx, qy) => {
    const cx = Math.max(x + r, Math.min(x + w - r, qx));
    const cy = Math.max(y + r, Math.min(y + h - r, qy));
    const dx = qx - cx, dy = qy - cy;
    return dx * dx + dy * dy <= r * r;
  }, paint);
}

function polygon(points, paint) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of points) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  eachPixel(x0, y0, x1, y1, (qx, qy) => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i], [xj, yj] = points[j];
      if (yi > qy !== yj > qy &&
          qx < ((xj - xi) * (qy - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }, paint);
}

// Thick line with round ends: arms, straps, steam, scoring slashes.
function capsule(x1, y1, x2, y2, r, paint) {
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  eachPixel(Math.min(x1, x2) - r, Math.min(y1, y2) - r,
    Math.max(x1, x2) + r, Math.max(y1, y2) + r, (qx, qy) => {
      let t = ((qx - x1) * dx + (qy - y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const ex = qx - (x1 + t * dx), ey = qy - (y1 + t * dy);
      return ex * ex + ey * ey <= r * r;
    }, paint);
}

// An arc drawn as a chain of small capsules: closed happy eyes, smiles,
// steam curls, the rim of a bowl.
function arc(cx, cy, rx, ry, a0, a1, r, paint) {
  const steps = 28;
  let prev = null;
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    const p = [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
    if (prev) capsule(prev[0], prev[1], p[0], p[1], r, paint);
    prev = p;
  }
}

// Irregular flour splat: radius wobbles with angle, differently per seed.
function splat(cx, cy, r, seed, paint) {
  eachPixel(cx - r * 1.5, cy - r * 1.5, cx + r * 1.5, cy + r * 1.5,
    (qx, qy) => {
      const dx = qx - cx, dy = qy - cy;
      const d = Math.sqrt(dx * dx + dy * dy);
      const a = Math.atan2(dy, dx);
      const wobble = 1 + 0.17 * Math.sin(a * 3 + seed) +
        0.11 * Math.sin(a * 5 + seed * 2.7) +
        0.06 * Math.sin(a * 8 + seed * 5.1);
      return d <= r * wobble;
    }, paint);
}

// Seeded generator: same flour dust in the same places every run.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// A dusting of small specks inside an ellipse.
function speckles(cx, cy, rx, ry, n, seed, color, rMax, alpha) {
  const rand = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand());
    const x = cx + Math.cos(a) * rx * d;
    const y = cy + Math.sin(a) * ry * d;
    const r = 1.5 + rand() * rMax;
    circle(x, y, r, [...color, alpha * (0.45 + rand() * 0.55)]);
  }
}

// Soft elliptical shadow, darkest in the middle, fading out.
function shadow(cx, cy, rx, ry, strength) {
  ellipse(cx, cy, rx, ry, (qx, qy) => {
    const dx = (qx - cx) / rx, dy = (qy - cy) / ry;
    const d = Math.min(1, Math.sqrt(dx * dx + dy * dy));
    return [96, 52, 34, strength * (1 - d) * (1 - d)];
  });
}

// Radial glow, for the lamp, the window light and the proud eye.
function glow(cx, cy, r, color, strength) {
  circle(cx, cy, r, (qx, qy) => {
    const d = Math.min(1, Math.hypot(qx - cx, qy - cy) / r);
    return [...color, strength * (1 - d) * (1 - d)];
  });
}

// --- the kitchen ------------------------------------------------------
// Warm gradient wall with a pool of light behind the hero.
rect(0, 0, SIZE, SIZE, (qx, qy) => mix(WALL_TOP, WALL_LOW, qy / SIZE));
glow(512, 470, 560, GLOW, 0.55);

// Faint tile lines on the back wall, kept very quiet.
for (let x = 64; x < SIZE; x += 128) {
  rect(x, 0, 3, 836, [255, 236, 205, 0.35]);
}
for (let y = 96; y < 836; y += 128) {
  rect(0, y, SIZE, 3, [255, 236, 205, 0.3]);
}

// Window on the left, late sun pouring in.
shadow(168, 300, 150, 190, 0.18);
rrect(48, 96, 240, 392, 26, WOOD_DARK);
rrect(66, 114, 204, 356, 18, (qx, qy) =>
  mix([255, 238, 190], [250, 196, 138], (qy - 114) / 356));
circle(128, 196, 42, [255, 252, 230, 0.95]); // the sun itself
glow(128, 196, 120, [255, 244, 200], 0.5);
// Hills and a tiny house silhouette outside, soft and far away.
ellipse(90, 470, 130, 62, [233, 168, 110, 0.8]);
ellipse(240, 478, 120, 52, [222, 152, 100, 0.8]);
rect(164, 96, 8, 392, WOOD_DARK);
rect(48, 282, 240, 8, WOOD_DARK);
rrect(36, 482, 264, 22, 9, WOOD);
// A basil pot on the sill.
polygon([[196, 482], [246, 482], [238, 440], [204, 440]], RED);
for (const [lx, ly, lr] of [[206, 428, 17], [228, 416, 20], [244, 432, 15],
                            [218, 402, 15]]) {
  circle(lx, ly, lr, LEAF);
  circle(lx - 5, ly - 6, lr * 0.55, mix(LEAF, [255, 255, 220], 0.35));
}

// Sunbeam slanting across the room, flour motes drifting inside it.
polygon([[80, 150], [280, 130], [760, 700], [430, 780]],
  [255, 244, 205, 0.16]);
speckles(420, 430, 300, 240, 90, 1234, FLOUR, 2.6, 0.5);

// Shelf on the right with jars — one of them, tellingly, empty.
shadow(856, 330, 170, 26, 0.2);
rrect(716, 316, 286, 20, 8, WOOD);
rrect(716, 316, 286, 8, 4, WOOD_LIGHT);
function jar(x, h, w, fill, lid) {
  rrect(x, 316 - h, w, h, 12, [255, 250, 238, 0.55]);
  rrect(x + 5, 316 - h * 0.62, w - 10, h * 0.62 - 4, 9, fill);
  rrect(x - 3, 316 - h - 14, w + 6, 18, 7, lid);
  rect(x + 9, 316 - h + 12, 7, h - 34, [255, 255, 255, 0.5]);
}
jar(736, 96, 62, [246, 214, 150], RED); // pasta-ish gold
jar(816, 122, 70, [214, 120, 84], TEAL_DARK); // lentils
jar(904, 84, 58, [255, 252, 244, 0.25], ORANGE); // the flour jar: empty
// A hanging pan and a ladle under the shelf.
capsule(946, 336, 946, 368, 5, INK);
circle(946, 408, 42, [88, 84, 92]);
circle(946, 408, 32, [118, 114, 124]);
capsule(856, 336, 856, 392, 5, WOOD_DARK);
ellipse(856, 418, 23, 29, [150, 146, 154]);

// String of warm bulbs across the top, sagging between two points.
for (let i = 0; i <= 40; i++) {
  const t = i / 40;
  const x = 300 + t * 690;
  const y = 44 + Math.sin(t * Math.PI) * 56;
  if (i > 0) {
    const pt = (i - 1) / 40;
    capsule(300 + pt * 690, 44 + Math.sin(pt * Math.PI) * 56, x, y, 2.5,
      [120, 78, 52, 0.8]);
  }
}
for (let i = 0; i < 7; i++) {
  const t = (i + 0.5) / 7;
  const x = 300 + t * 690;
  const y = 44 + Math.sin(t * Math.PI) * 56;
  capsule(x, y, x, y + 16, 3, INK);
  glow(x, y + 30, 44, [255, 214, 140], 0.55);
  circle(x, y + 30, 13, [255, 226, 160]);
  circle(x - 4, y + 25, 5, [255, 252, 235]);
}

// Counter: warm wood, front face darker, plank seams.
rect(0, 828, SIZE, 196, (qx, qy) =>
  mix(WOOD_LIGHT, WOOD, Math.min(1, (qy - 828) / 60)));
rect(0, 828, SIZE, 14, mix(WOOD_LIGHT, [255, 230, 190], 0.45));
rect(0, 928, SIZE, 96, (qx, qy) => mix(WOOD, WOOD_DARK, (qy - 928) / 96));
for (let x = 90; x < SIZE; x += 170) {
  rect(x, 842, 4, 84, [150, 92, 50, 0.45]);
}
shadow(512, 902, 330, 44, 0.35); // the hero's ground shadow

// The flour bag, tipped over on the left — the other combatant.
// It lies on its side, mouth open, flour spilling toward the robot.
shadow(178, 896, 180, 34, 0.3);
ellipse(308, 896, 132, 34, [...FLOUR, 0.95]); // the spill, flat on top
splat(238, 888, 62, 2.9, FLOUR);
splat(356, 902, 48, 7.3, [...FLOUR, 0.9]);
speckles(320, 884, 210, 46, 130, 555, FLOUR, 3.4, 0.95);
polygon([[66, 760], [196, 724], [268, 800], [238, 892], [96, 900],
         [52, 830]], (qx, qy) => mix(SACK, SACK_SHADE, (qy - 720) / 190));
polygon([[196, 724], [268, 800], [238, 892], [196, 850], [188, 772]],
  SACK_SHADE);
ellipse(248, 842, 34, 52, [196, 168, 128]); // open mouth of the bag
ellipse(248, 842, 24, 40, FLOUR);
splat(120, 812, 44, 4.1, [...FLOUR, 0.85]); // flour all over the bag too
// Label with a wheat stalk: three grains each side of a stem.
rrect(96, 772, 84, 96, 10, [252, 244, 222]);
capsule(138, 852, 138, 792, 4, [196, 140, 66]);
for (let i = 0; i < 4; i++) {
  const y = 800 + i * 14;
  ellipse(124, y, 13, 7, [222, 170, 88]);
  ellipse(152, y, 13, 7, [222, 170, 88]);
}
ellipse(138, 788, 9, 15, [232, 186, 102]);

// Mixing bowl on the right, spoon resting, dough smear inside.
shadow(862, 900, 128, 26, 0.3);
capsule(884, 806, 952, 724, 9, WOOD_DARK); // spoon handle
ellipse(958, 714, 20, 26, WOOD_LIGHT);
polygon([[742, 812], [982, 812], [946, 896], [778, 896]],
  (qx, qy) => mix(RED, [168, 62, 50], (qy - 812) / 90));
ellipse(862, 812, 120, 26, [250, 238, 216]);
ellipse(862, 810, 104, 20, [238, 216, 178]);
splat(830, 806, 30, 9.2, [...FLOUR, 0.8]);
speckles(862, 862, 120, 40, 50, 777, FLOUR, 3, 0.85);
// Two eggs and a rolling pin keeping the bowl company.
ellipse(712, 884, 24, 30, CREAM);
ellipse(756, 892, 22, 27, mix(CREAM, [240, 200, 160], 0.5));
capsule(636, 918, 792, 918, 17, WOOD_LIGHT);
capsule(612, 918, 640, 918, 9, WOOD_DARK);
capsule(788, 918, 816, 918, 9, WOOD_DARK);

// --- the robot --------------------------------------------------------
// Stubby legs and big shoes, planted wide for the heavy lift.
capsule(452, 848, 444, 902, 26, TEAL_DARK);
capsule(572, 848, 580, 902, 26, TEAL_DARK);
ellipse(436, 910, 56, 24, ORANGE);
ellipse(588, 910, 56, 24, ORANGE);
ellipse(420, 900, 34, 13, mix(ORANGE, [255, 230, 200], 0.45));
ellipse(572, 900, 34, 13, mix(ORANGE, [255, 230, 200], 0.45));
splat(452, 904, 26, 3.3, [...FLOUR, 0.9]); // floury footprints, earned
splat(596, 908, 22, 8.8, [...FLOUR, 0.85]);

// Arms first (behind the board): segmented, straining upward.
// Left arm reaches to the board's left end, right arm to its right end.
function arm(shoulder, elbow, hand) {
  capsule(shoulder[0], shoulder[1], elbow[0], elbow[1], 34, TEAL_DARK);
  capsule(shoulder[0], shoulder[1], elbow[0], elbow[1], 27, TEAL);
  capsule(elbow[0], elbow[1], hand[0], hand[1], 30, TEAL_DARK);
  capsule(elbow[0], elbow[1], hand[0], hand[1], 23, TEAL_LIGHT);
  circle(elbow[0], elbow[1], 30, ORANGE); // elbow joint
  circle(elbow[0] - 8, elbow[1] - 9, 11, mix(ORANGE, [255, 235, 205], 0.5));
  circle(shoulder[0], shoulder[1], 40, TEAL_DARK);
  circle(shoulder[0], shoulder[1], 31, TEAL);
  // Mitten hand cupping under the board, three stubby fingers.
  ellipse(hand[0], hand[1] + 16, 40, 30, TEAL_DARK);
  ellipse(hand[0], hand[1] + 12, 34, 25, TEAL);
  for (const dx of [-24, 0, 24]) {
    capsule(hand[0] + dx, hand[1] + 8, hand[0] + dx * 1.15, hand[1] - 22,
      11, TEAL);
  }
  splat(hand[0] + 6, hand[1] + 18, 24, hand[0] / 97, [...FLOUR, 0.9]);
}
arm([396, 686], [314, 552], [338, 372]);
arm([628, 686], [718, 544], [692, 356]);

// Body: a rounded enamel barrel, lit from the window side.
rrect(368, 636, 288, 252, 84, (qx, qy) => {
  const side = Math.abs(qx - 488) / 150;
  return mix(TEAL_LIGHT, TEAL_DARK, Math.min(1, side * side + 0.12));
});
ellipse(448, 700, 52, 86, [255, 255, 255, 0.2]); // enamel highlight
// A little heart light on the chest above the apron, glowing with pride.
glow(512, 668, 34, [255, 150, 120], 0.55);
circle(501, 662, 11, RED);
circle(523, 662, 11, RED);
polygon([[491, 666], [533, 666], [512, 692]], RED);

// Apron: bib, skirt, waist strap, pocket — and a flour battlefield.
polygon([[448, 690], [576, 690], [612, 884], [412, 884]],
  (qx, qy) => mix(APRON, APRON_SHADE, (qy - 690) / 210));
polygon([[448, 690], [576, 690], [584, 742], [440, 742]], APRON);
capsule(452, 692, 470, 646, 10, APRON_SHADE); // neck straps
capsule(572, 692, 554, 646, 10, APRON_SHADE);
rect(404, 756, 216, 20, RED); // waist strap, a cheerful stripe
rect(404, 756, 216, 7, mix(RED, [255, 220, 200], 0.4));
polygon([[588, 766], [634, 792], [606, 822], [584, 792]], RED); // bow tail
polygon([[588, 766], [640, 748], [632, 790], [590, 790]], RED);
circle(590, 776, 13, [176, 62, 50]);
rrect(462, 806, 100, 62, 14, APRON_SHADE); // pocket
rrect(462, 806, 100, 62, 14, [0, 0, 0, 0]);
capsule(462, 824, 562, 824, 4, [196, 168, 132]);
// A wooden spoon tucked in the pocket, also floury.
capsule(536, 812, 556, 756, 8, WOOD);
ellipse(560, 744, 17, 22, WOOD_LIGHT);
splat(560, 744, 15, 6.6, [...FLOUR, 0.9]);
// The flour war, recorded on the apron: splats, a handprint, dust.
splat(472, 738, 34, 1.7, [...FLOUR, 0.95]);
splat(560, 714, 24, 5.4, [...FLOUR, 0.9]);
splat(508, 858, 38, 9.9, [...FLOUR, 0.92]);
splat(444, 824, 21, 3.1, [...FLOUR, 0.85]);
circle(520, 782, 17, [...FLOUR, 0.95]); // palm of the handprint
for (const [fx, fy] of [[498, 756], [512, 748], [528, 750], [542, 760]]) {
  capsule(520, 778, fx, fy, 7, [...FLOUR, 0.95]);
}
speckles(512, 788, 104, 100, 170, 4242, FLOUR, 3.2, 0.95);

// Neck, then the head: big, round, hopeful.
rect(482, 606, 60, 44, TEAL_DARK);
rect(482, 618, 60, 8, [30, 84, 86]);
circle(348, 548, 34, ORANGE); // ear caps
circle(676, 548, 34, ORANGE);
circle(348, 548, 19, mix(ORANGE, [255, 232, 200], 0.4));
circle(676, 548, 19, mix(ORANGE, [255, 232, 200], 0.4));
rrect(348, 424, 328, 238, 92, (qx, qy) => {
  const side = Math.abs(qx - 492) / 170;
  return mix(mix(TEAL_LIGHT, CREAM, 0.35), TEAL,
    Math.min(1, side * side + 0.1));
});
ellipse(428, 486, 58, 74, [255, 255, 255, 0.28]);
splat(640, 452, 34, 2.2, [...FLOUR, 0.9]); // flour on the crown
speckles(600, 470, 70, 44, 60, 99, FLOUR, 3, 0.9);

// A tiny chef hat perched at a jaunty angle, also dusted.
polygon([[372, 448], [452, 424], [462, 462], [384, 484]], CREAM);
circle(392, 424, 34, CREAM);
circle(430, 408, 40, CREAM);
circle(462, 430, 30, CREAM);
circle(418, 396, 26, [255, 252, 244]);
splat(436, 414, 26, 7.7, [...FLOUR, 0.95]);
capsule(380, 470, 458, 446, 5, APRON_SHADE);

// Face screen.
rrect(392, 468, 240, 156, 64, (qx, qy) =>
  mix([52, 76, 82], SCREEN, (qy - 468) / 156));
ellipse(452, 506, 66, 30, [255, 255, 255, 0.13]); // screen sheen

// THE eye: left one wide, glowing, squinting with pride under a lid.
glow(462, 540, 74, EYE, 0.75);
ellipse(462, 540, 34, 38, EYE);
ellipse(462, 546, 22, 27, mix(EYE, [255, 160, 60], 0.55));
circle(462, 548, 13, EYE_CORE);
circle(452, 528, 8, [255, 255, 248]);
// Heavy proud eyelid slanting down over the top of the glow.
polygon([[420, 500], [506, 516], [506, 492], [420, 478]], SCREEN);
arc(462, 540, 37, 40, Math.PI * 1.08, Math.PI * 1.72, 6, EYE_CORE);
// Right eye squeezed shut in triumph: a happy arc.
arc(566, 548, 30, 24, Math.PI * 1.12, Math.PI * 1.88, 8, EYE);
glow(566, 536, 46, EYE, 0.4);
// Raised hopeful brows.
arc(462, 496, 40, 20, Math.PI * 1.15, Math.PI * 1.8, 7, EYE);
arc(566, 510, 34, 17, Math.PI * 1.2, Math.PI * 1.85, 7, EYE);
// Small open smile, mid "ta-daa".
arc(514, 578, 26, 20, Math.PI * 0.12, Math.PI * 0.88, 7, EYE_CORE);
ellipse(514, 592, 15, 11, [255, 170, 110]);
ellipse(514, 596, 9, 6, [255, 140, 120]);
// Blush, and flour splatted across one cheek of the screen.
ellipse(424, 584, 22, 13, [...BLUSH, 0.75]);
ellipse(604, 584, 22, 13, [...BLUSH, 0.75]);
splat(606, 500, 30, 4.4, [...FLOUR, 0.95]);
splat(414, 606, 20, 8.1, [...FLOUR, 0.9]);
speckles(520, 548, 112, 70, 70, 31337, FLOUR, 2.6, 0.85);
// A dust cloud still hanging around the head from the battle.
for (const [cx, cy, r] of [[340, 470, 40], [684, 462, 44], [640, 410, 32],
                           [386, 402, 30]]) {
  splat(cx, cy, r, cx / 61, [...FLOUR, 0.4]);
}
speckles(512, 470, 260, 110, 110, 2024, FLOUR, 3, 0.75);

// --- the board and the loaf: the centre joke --------------------------
// Board hoisted overhead, tilting under the weight, heavier side down.
shadow(520, 398, 290, 30, 0.22); // its shadow falls on the robot
polygon([[232, 348], [806, 310], [812, 348], [238, 388]],
  (qx, qy) => mix(WOOD_LIGHT, WOOD, (qy - 308) / 84));
polygon([[238, 388], [812, 348], [812, 362], [238, 402]], WOOD_DARK);
capsule(258, 356, 786, 320, 4, [160, 96, 52, 0.7]); // grain
capsule(262, 374, 790, 336, 4, [160, 96, 52, 0.55]);
circle(300, 364, 9, [150, 88, 46, 0.8]); // a knot in the wood
speckles(520, 344, 270, 22, 120, 606, FLOUR, 3.2, 0.95);
// Fingertips gripping over the front edge of the board.
for (const hx of [338, 692]) {
  const edgeY = 388 - (hx - 238) * (40 / 574);
  for (const dx of [-26, 0, 26]) {
    capsule(hx + dx, edgeY + 16, hx + dx, edgeY - 12, 11, TEAL);
    circle(hx + dx, edgeY - 12, 11, TEAL_LIGHT);
  }
  splat(hx, edgeY + 6, 20, hx / 83, [...FLOUR, 0.85]);
}

// The loaf. One gradient paint shared by every part, so the proud dome
// and the sagging slide read as a single, unfortunate bread.
const crustPaint = (qx, qy) => {
  const t = Math.max(0, Math.min(1, (qy - 128) / 300));
  const base = t < 0.45
    ? mix(CRUST_TOP, CRUST, t / 0.45)
    : mix(CRUST, CRUST_DARK, (t - 0.45) / 0.55);
  const lit = Math.max(0, 1 - Math.hypot(qx - 420, qy - 190) / 330);
  return mix(base, [255, 214, 150], lit * 0.4);
};
shadow(500, 338, 250, 24, 0.3); // loaf shadow on the board
ellipse(462, 252, 222, 104, crustPaint); // main body
ellipse(388, 218, 146, 92, crustPaint); // the tall, proud left dome
ellipse(552, 230, 128, 78, crustPaint); // shoulder sloping away
capsule(612, 264, 770, 350, 56, crustPaint); // the sag, sliding right
ellipse(792, 394, 50, 74, crustPaint); // tip drooping off the board
ellipse(800, 442, 36, 32, crustPaint); // ...and stretching further
// A darker crease where the loaf folds over the board's edge.
arc(742, 330, 52, 66, Math.PI * 0.15, Math.PI * 0.95, 7,
  [...CRUST_DARK, 0.65]);
arc(790, 404, 40, 58, Math.PI * 0.1, Math.PI * 0.8, 6,
  [...CRUST_DARK, 0.5]);
// Toasted underside of the drooping tip.
ellipse(812, 462, 30, 18, [...CRUST_DARK, 0.55]);

// Scoring: three pale slashes that opened in the oven, plus one on the
// sagging part that has stretched into a grin.
function slash(x1, y1, x2, y2, bend) {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 + bend;
  capsule(x1, y1 + 4, mx, my + 4, 10, [...CRUST_DARK, 0.5]);
  capsule(mx, my + 4, x2, y2 + 4, 10, [...CRUST_DARK, 0.5]);
  capsule(x1, y1, mx, my, 8, SCORE);
  capsule(mx, my, x2, y2, 8, SCORE);
  capsule(x1 + 8, y1 - 2, mx, my - 3, 4, [255, 244, 214]);
}
slash(330, 188, 438, 156, -18);
slash(404, 242, 522, 204, -16);
slash(312, 272, 418, 240, -12);
slash(646, 294, 736, 348, 14); // the stretched grin on the slide
// Flour dust still clinging to the crust.
splat(404, 168, 40, 1.2, [...FLOUR, 0.75]);
splat(540, 196, 30, 6.1, [...FLOUR, 0.65]);
speckles(470, 210, 200, 74, 150, 808, FLOUR, 3.4, 0.85);
speckles(760, 380, 60, 80, 40, 909, FLOUR, 3, 0.8);
// Crumbs and a last drift of flour falling from the board.
speckles(540, 420, 300, 36, 70, 111, FLOUR, 2.8, 0.8);
for (const [cx, cy] of [[356, 330], [612, 316], [700, 402], [452, 336]]) {
  circle(cx, cy, 6, CRUST);
  circle(cx - 2, cy - 2, 3, CRUST_TOP);
}

// Steam curls and pride sparkles above the loaf.
for (const [sx, sy, flip] of [[372, 96, 1], [500, 74, -1], [616, 104, 1]]) {
  for (let i = 0; i < 22; i++) {
    const t = i / 22;
    const x = sx + Math.sin(t * Math.PI * 2.2) * 17 * flip;
    const y = sy + 44 - t * 66;
    circle(x, y, 9 - t * 4, [255, 250, 240, 0.5 - t * 0.3]);
  }
}
function sparkle(cx, cy, r) {
  glow(cx, cy, r * 2.4, [255, 216, 140], 0.6);
  polygon([[cx, cy - r], [cx + r * 0.26, cy - r * 0.26],
           [cx + r, cy], [cx + r * 0.26, cy + r * 0.26],
           [cx, cy + r], [cx - r * 0.26, cy + r * 0.26],
           [cx - r, cy], [cx - r * 0.26, cy - r * 0.26]],
    [255, 222, 150]);
}
sparkle(238, 196, 26);
sparkle(858, 252, 22);
sparkle(792, 128, 18);
sparkle(300, 452, 16);

// Gentle vignette to keep the eye on the hero.
rect(0, 0, SIZE, SIZE, (qx, qy) => {
  const d = Math.hypot(qx - 512, qy - 500) / 760;
  return [110, 58, 36, Math.max(0, d - 0.72) * 0.5];
});

// --- PNG encoding (Node stdlib only) ----------------------------------
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

// Average the supersampled canvas down to the final size.
const raw = Buffer.alloc(SIZE * (1 + SIZE * 3));
for (let y = 0; y < SIZE; y++) {
  const row = y * (1 + SIZE * 3);
  raw[row] = 0; // filter: none
  for (let x = 0; x < SIZE; x++) {
    for (let ch = 0; ch < 3; ch++) {
      let sum = 0;
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          sum += px[((y * SS + dy) * W + x * SS + dx) * 3 + ch];
        }
      }
      raw[row + 1 + x * 3 + ch] = Math.round(sum / (SS * SS));
    }
  }
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // colour type: truecolour RGB
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

if (png.length > 1024 * 1024) {
  throw new Error(`entry.png is ${png.length} bytes, over the 1 MiB gate`);
}
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
console.log(`wrote ${join(outDir, "entry.png")} (${SIZE}x${SIZE}, ` +
  `${png.length} bytes)`);
