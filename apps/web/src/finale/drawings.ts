type Brush = CanvasRenderingContext2D;
type P = readonly [x: number, y: number];
type Look = {
  skin: readonly [light: string, shade: string, line: string];
  hair: readonly [light: string, base: string, shade: string];
  iris: readonly [glow: string, base: string, deep: string];
  rim: readonly [left: string, right: string];
  slit: boolean;
  /** Each lock: middle and width at the top, its tip, how far it swings. */
  locks: readonly (readonly [at: number, width: number, x: number, y: number, bend: number])[];
};

const ink = "#12041c";
const hero: Look = {
  skin: ["#ffd8b4", "#d8746a", "#6d2463"],
  hair: ["#fffbd6", "#ffcb2e", "#ef7a12"],
  iris: ["#d2ffff", "#22d3f5", "#063a78"],
  rim: ["#fff7d8", "#ff5c9e"],
  slit: false,
  locks: [
    [36, 200, 146, 452, -30],
    [1164, 200, 1050, 420, 30],
    [250, 190, 236, 200, -50],
    [985, 190, 1010, 176, 60],
    [404, 170, 428, 226, -40],
    [830, 180, 776, 182, 50],
    [690, 150, 672, 164, 30],
    [560, 190, 606, 268, -30],
  ],
};
const rival: Look = {
  skin: ["#dccbf0", "#8f66bd", "#2f1466"],
  hair: ["#9fb4ff", "#3b2a9e", "#160a4a"],
  iris: ["#ffe9c0", "#ff3a4a", "#6d0230"],
  rim: ["#7af0ff", "#ff4a8a"],
  slit: true,
  locks: [
    [70, 260, 196, 620, -60],
    [1140, 260, 1010, 640, 50],
    [250, 220, 262, 300, -70],
    [980, 230, 930, 168, 40],
    [420, 200, 470, 196, -50],
    [800, 190, 716, 150, 40],
    [620, 230, 520, 330, 60],
  ],
};

const shape = (path: string) => new Path2D(path);
const fill = (x: Brush, path: string, color: string) => {
  x.fillStyle = color;
  x.fill(shape(path));
};
const trace = (x: Brush, path: string, width: number, color = ink) => {
  x.strokeStyle = color;
  x.lineWidth = width;
  x.stroke(shape(path));
};
const oval = (x: Brush, [cx, cy]: P, rx: number, ry: number, color: string | CanvasGradient) => {
  x.fillStyle = color;
  x.beginPath();
  x.ellipse(cx, cy, rx, ry, 0, 0, 7);
  x.fill();
};
const within = (x: Brush, path: string, paint: () => void) => {
  x.save();
  x.clip(shape(path));
  paint();
  x.restore();
};
/** Paints the right half of a face and its mirror image. */
const twice = (x: Brush, paint: () => void) => {
  paint();
  x.save();
  x.transform(-1, 0, 0, 1, 1200, 0);
  paint();
  x.restore();
};

/** `wide` tears the eye open, from narrowed at 0 to terror at 1. */
function eye(x: Brush, { iris, skin, slit }: Look, wide: number) {
  const up = wide * 30;
  const down = wide * 26;
  const open = `M690 352 C745 ${300 - up} 832 ${250 - up} 908 ${244 - up} C948 ${242 - up} 974 262 984 300 C962 ${348 + down * 0.6} 900 ${376 + down} 830 ${382 + down} C780 ${384 + down} 728 ${374 + down * 0.4} 690 352 Z`;
  fill(x, open, "#fff");
  within(x, open, () => {
    const size = 1 - wide * 0.4;
    x.save();
    x.translate(838, 311 + wide * 4);
    x.scale(size, size);
    oval(x, [0, 0], 70, 80, ink);
    const depth = x.createLinearGradient(0, -60, 0, 66);
    for (const [i, c] of [iris[2], iris[1], iris[0]].entries()) depth.addColorStop(i / 2, c);
    oval(x, [0, 0], 62, 72, depth);
    x.globalAlpha = 0.6;
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const far = 0.74 + ((i * 7) % 5) * 0.05;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      trace(x, `M${c * 26} ${s * 34} L${c * 62 * far} ${s * 72 * far}`, 3, iris[0]);
    }
    x.globalAlpha = 1;
    oval(x, [0, 0], slit ? 13 : 23, slit ? 44 : 28, ink);
    x.restore();
    fill(
      x,
      `M680 356 C745 ${304 - up} 832 ${254 - up} 908 ${248 - up} L1000 ${250 - up} L1000 318 C960 ${290 - up} 850 ${292 - up} 690 380 Z`,
      "rgba(40, 6, 70, .5)",
    );
    oval(x, [808, 282], 19 * size, 15 * size, "#fff");
    oval(x, [866, 346], 9 * size, 9 * size, "#fff");
  });
  fill(
    x,
    `M664 370 C730 ${288 - up} 822 ${230 - up} 906 ${216 - up} C956 ${210 - up} 998 ${230 - up * 0.6} 1014 272 L1046 262 C1034 296 1012 316 984 306 C972 ${266 - up * 0.4} 946 ${252 - up} 908 ${254 - up} C832 ${262 - up} 748 ${308 - up * 0.5} 690 354 Z`,
    ink,
  );
  fill(
    x,
    `M988 300 C964 ${356 + down * 0.6} 900 ${386 + down} 830 ${393 + down} L770 ${390 + down} C864 ${382 + down} 930 ${354 + down} 964 306 Z`,
    ink,
  );
  trace(x, `M770 ${250 - up} C846 ${198 - up} 940 ${182 - up} 1010 ${212 - up}`, 5, skin[2]);
  trace(x, `M750 ${412 + down} C830 ${426 + down} 900 ${414 + down} 956 ${378 + down}`, 5, skin[1]);
}

/** A face from the brows to the cheeks, over 1200 x 600. */
function face(x: Brush, look: Look, wide: number) {
  const { skin, hair, rim } = look;
  const head =
    "M80 -40 L1120 -40 L1106 260 C1094 400 1054 520 985 640 L215 640 C146 520 106 400 94 260 Z";
  fill(x, head, skin[0]);
  within(x, head, () => {
    for (const [at, width, tx, ty, bend] of look.locks)
      fill(
        x,
        `M${at - width / 2 - 10} -60 C${at - width / 2 + bend} ${ty * 0.4} ${tx + bend} ${ty * 0.6} ${tx + 26} ${ty + 46} C${tx + 60} ${ty * 0.7} ${at + width / 2 + 40} ${ty * 0.4} ${at + width / 2 + 40} -60 Z`,
        skin[1],
      );
    fill(
      x,
      "M860 -40 L1130 -40 L1110 640 L800 640 C876 560 920 480 896 424 L1010 336 L1028 226 L900 160 Z",
      skin[1],
    );
    twice(x, () => fill(x, "M630 280 L704 346 L672 370 L752 400 L668 432 L618 366 Z", skin[1]));
    fill(
      x,
      "M602 306 C620 390 640 470 672 552 L640 640 L588 640 C612 560 604 440 602 306 Z",
      skin[1],
    );
    trace(x, "M80 -40 L94 260 C106 400 146 520 215 640", 34, rim[0]);
    trace(x, "M1120 -40 L1106 260 C1094 400 1054 520 985 640", 34, rim[1]);
  });
  trace(x, head, 9);
  trace(x, "M584 334 C578 424 566 484 546 548", 5, skin[2]);
  twice(x, () => {
    trace(x, "M624 232 C616 262 620 288 636 306", 7, skin[2]);
    trace(x, "M607 258 C604 276 606 290 611 300", 5, skin[2]);
    eye(x, look, wide);
    x.save();
    x.translate(0, wide * -58);
    fill(
      x,
      "M630 284 L640 226 L690 204 L896 104 C962 74 1052 88 1112 160 C1040 132 976 140 918 170 L712 296 C684 310 652 306 630 284 Z",
      hair[2],
    );
    fill(
      x,
      "M654 250 L700 220 L902 122 C944 104 990 100 1026 114 C976 118 944 128 908 146 L706 252 Z",
      hair[1],
    );
    trace(
      x,
      "M630 284 L640 226 L690 204 L896 104 C962 74 1052 88 1112 160 C1040 132 976 140 918 170 L712 296 C684 310 652 306 630 284 Z",
      8,
    );
    x.restore();
  });
  if (wide) {
    fill(x, "M1004 372 C1030 420 1036 446 1016 460 C992 470 976 450 984 424 Z", "#c8f6ff");
    trace(x, "M1004 372 C1030 420 1036 446 1016 460 C992 470 976 450 984 424 Z", 6);
    for (let i = 0; i < 8; i++)
      trace(x, `M${740 + i * 26} 420 L${736 + i * 26} ${486 - Math.abs(i - 3) * 9}`, 4, skin[2]);
  } else {
    trace(x, "M190 424 L306 476", 6, skin[2]);
    trace(x, "M206 466 L290 502", 5, skin[2]);
  }
}

/** The hair that falls into a face, a layer of its own so that the wind can move it. */
function locks(x: Brush, look: Look) {
  const [light, base, shade] = look.hair;
  for (const [at, width, tx, ty, bend] of look.locks) {
    const a = at - width / 2;
    const b = at + width / 2;
    const lock = `M${a} -60 C${a + bend} ${ty * 0.3} ${tx + bend * 0.8} ${ty * 0.55} ${tx} ${ty} C${tx + bend * 0.3 + 26} ${ty * 0.6} ${b + bend * 0.4} ${ty * 0.35} ${b} -60 Z`;
    fill(x, lock, base);
    within(x, lock, () => {
      fill(
        x,
        `M${at + width * 0.12} -60 C${at + bend} ${ty * 0.3} ${tx + bend * 0.4 + 12} ${ty * 0.6} ${tx} ${ty} L${b + 80} ${ty} L${b + 80} -60 Z`,
        shade,
      );
      fill(
        x,
        `M${a + width * 0.2} -60 C${a + width * 0.2 + bend} ${ty * 0.2} ${tx + bend - 10} ${ty * 0.45} ${tx - 4} ${ty * 0.72} C${tx + bend - 22} ${ty * 0.4} ${a + width * 0.36 + bend * 0.4} ${ty * 0.2} ${a + width * 0.4} -60 Z`,
        light,
      );
    });
    trace(x, lock, 8);
  }
}

/** Sounds as a manga letters them: ゴ rumbles, ド and ン are the blow. Each about 100 x 110. */
const letters = {
  go: "M-2 34 L72 8 L102 24 L86 116 L56 104 L66 44 L10 62 Z M-8 92 L64 74 L70 100 L2 116 Z M82 -8 L97 -17 L108 12 Z M106 -16 L121 -24 L130 5 Z",
  do: "M16 -6 L50 -16 L43 118 L25 106 Z M44 26 L108 60 L88 84 L43 58 Z M66 4 L81 -6 L94 22 Z M90 -7 L105 -16 L116 12 Z",
  n: "M2 8 L24 -6 L68 32 L46 48 Z M-6 86 C54 84 94 46 112 -12 L146 10 C122 84 68 118 2 118 Z",
  mark: "M4 -16 L46 -24 L25 72 L17 72 Z M8 86 L34 81 L37 106 L13 109 Z",
};

const sheet = (w: number, h: number, paint: (x: Brush) => void) => {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const x = canvas.getContext("2d");
  if (x) {
    x.lineJoin = "round";
    x.lineCap = "round";
    paint(x);
  }
  return canvas;
};
const portrait = (paint: (x: Brush) => void) => () =>
  sheet(960, 480, (x) => {
    x.scale(0.8, 0.8);
    paint(x);
  });
const letter = (path: string) => () =>
  sheet(320, 320, (x) => {
    x.translate(54, 72);
    x.scale(1.7, 1.7);
    x.lineJoin = "miter";
    x.miterLimit = 3;
    trace(x, path, 20);
    fill(x, path, "#fff");
  });
const star = (size: number) =>
  `M${Array.from({ length: 26 }, (_, i) => {
    const r = i % 2 ? size * 0.42 : size * (0.72 + ((i * 5) % 7) * 0.05);
    const a = (i / 26) * Math.PI * 2;
    return `${160 + Math.cos(a) * r} ${160 + Math.sin(a) * r}`;
  }).join(" L")} Z`;
/** Where a fist lands: a flash cut from paper. */
const flash = () =>
  sheet(320, 320, (x) => {
    x.lineJoin = "miter";
    trace(x, star(146), 8);
    fill(x, star(146), "#ffd24a");
    fill(x, star(104), "#fff");
  });

export const drawings = [
  ["hero", portrait((x) => face(x, hero, 0))],
  ["heroHair", portrait((x) => locks(x, hero))],
  ["rival", portrait((x) => face(x, rival, 0))],
  ["shock", portrait((x) => face(x, rival, 1))],
  ["rivalHair", portrait((x) => locks(x, rival))],
  ["go", letter(letters.go)],
  ["do", letter(letters.do)],
  ["n", letter(letters.n)],
  ["mark", letter(letters.mark)],
  ["flash", flash],
] as const;
export type Drawing = (typeof drawings)[number][0];
