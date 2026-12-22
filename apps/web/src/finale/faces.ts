type Brush = CanvasRenderingContext2D;
type P = readonly [x: number, y: number];
type Look = {
  skin: readonly [light: string, shade: string, line: string];
  hair: readonly [light: string, base: string, shade: string];
  iris: readonly [glow: string, base: string, deep: string];
  slit: boolean;
};

const ink = "#12041c";
const hero: Look = {
  skin: ["#ffd8b4", "#c96f62", "#6d2447"],
  hair: ["#6a7bd8", "#332c5c", "#171230"],
  iris: ["#d2ffff", "#22d3f5", "#063a78"],
  slit: false,
};
/** His hair has caught fire. */
const burning: Look = { ...hero, hair: ["#fffbd6", "#ffcb2e", "#ef7a12"] };
const rival: Look = {
  skin: ["#dccbf0", "#8f66bd", "#2f1466"],
  hair: ["#9fb4ff", "#5a4f8c", "#241c48"],
  iris: ["#ffe9c0", "#ff3a4a", "#6d0230"],
  slit: true,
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

const brow =
  "M630 284 L640 226 L690 204 L896 104 C962 74 1052 88 1112 160 C1040 132 976 140 918 170 L712 296 C684 310 652 306 630 284 Z";

/** Both eyes under knitted brows. */
const glare = (x: Brush, look: Look, wide: number) =>
  twice(x, () => {
    const { skin, hair } = look;
    fill(x, "M630 280 L704 346 L672 370 L752 400 L668 432 L618 366 Z", skin[1]);
    trace(x, "M624 232 C616 262 620 288 636 306", 7, skin[2]);
    trace(x, "M607 258 C604 276 606 290 611 300", 5, skin[2]);
    eye(x, look, wide);
    x.save();
    x.translate(0, wide * -58);
    fill(x, brow, hair[2]);
    fill(
      x,
      "M654 250 L700 220 L902 122 C944 104 990 100 1026 114 C976 118 944 128 908 146 L706 252 Z",
      hair[1],
    );
    trace(x, brow, 8);
    x.restore();
  });

const noses = (x: Brush, { skin }: Look) => {
  fill(x, "M604 330 C612 400 634 452 662 486 L640 520 L598 514 Z", skin[1]);
  trace(x, "M604 344 C602 402 592 452 574 492", 5, skin[2]);
  trace(x, "M586 512 C596 520 612 520 622 512", 6, skin[2]);
};
const teeth = (x: Brush, from: number, to: number, step: number, middle: number) => {
  for (let i = -5; i <= 5; i++)
    trace(x, `M${600 + i * step} ${from} L${600 + i * step * middle} ${to}`, 4, "#a98fc4");
};

/** Clenched teeth, `slant` pulls one corner of the mouth up. */
const clench = (slant: number) => (x: Brush, look: Look) => {
  const mouth = `M452 ${700 + slant} C520 684 560 676 600 678 C650 676 696 684 748 ${696 - slant} C768 ${716 - slant} 758 ${752 - slant * 0.6} 728 ${778 - slant * 0.4} C680 794 640 798 600 798 C552 798 512 792 474 ${780 + slant * 0.3} C444 ${756 + slant * 0.6} 436 ${724 + slant} 452 ${700 + slant} Z`;
  fill(x, mouth, "#fff");
  within(x, mouth, () => {
    fill(x, "M430 670 L770 670 L770 702 C700 688 520 690 430 712 Z", "#c3aee0");
    teeth(x, 670, 810, 34, 0.98);
    trace(x, `M430 ${742 + slant * 0.6} C520 736 680 734 770 ${738 - slant * 0.6}`, 7, "#6d4a8c");
  });
  trace(x, mouth, 12);
  trace(x, "M556 838 C584 846 616 846 644 838", 7, look.skin[2]);
  twice(x, () => trace(x, "M780 640 C806 684 812 730 796 772", 7, look.skin[2]));
};
/** Screams with all he has. */
const roar = (x: Brush, look: Look) => {
  const mouth =
    "M600 652 C668 640 746 646 776 680 C800 716 792 790 764 846 C738 898 684 924 600 926 C516 924 462 898 436 846 C408 790 400 716 424 680 C454 646 532 640 600 652 Z";
  fill(x, mouth, "#2c0420");
  within(x, mouth, () => {
    fill(x, "M470 950 C470 826 540 784 600 812 C660 784 730 826 730 950 Z", "#d8405c");
    fill(x, "M590 816 C600 836 604 880 600 930 L612 930 C618 880 614 838 606 816 Z", "#8c1540");
    fill(
      x,
      "M400 620 L800 620 L784 716 L728 724 L706 752 L684 730 C640 736 560 736 516 730 L494 752 L472 724 L416 716 Z",
      "#fff",
    );
    fill(x, "M430 950 L452 884 L500 894 C560 888 640 888 700 894 L748 884 L770 950 Z", "#efe4fb");
    teeth(x, 620, 726, 48, 0.96);
    fill(
      x,
      "M660 610 L820 610 L800 950 L700 950 C740 850 740 740 660 610 Z",
      "rgba(60, 6, 80, .35)",
    );
  });
  trace(x, mouth, 13);
  twice(x, () => {
    trace(x, "M650 590 C720 596 796 634 820 700 C832 754 824 800 806 846", 9, look.skin[2]);
    trace(x, "M668 560 C690 572 694 596 678 610", 6, look.skin[2]);
  });
};
const gasp = (x: Brush, look: Look) => {
  const mouth =
    "M600 700 C640 694 676 704 684 740 C690 790 660 830 600 832 C540 830 510 790 516 740 C524 704 560 694 600 700 Z";
  fill(x, mouth, "#2c0420");
  within(x, mouth, () => {
    fill(x, "M500 690 L700 690 L690 728 L510 728 Z", "#fff");
    fill(x, "M530 850 C540 800 660 800 670 850 Z", "#b8405c");
  });
  trace(x, mouth, 11);
  twice(x, () => trace(x, "M752 640 C776 690 778 740 760 790", 6, look.skin[2]));
};
/** Marks as if painted with 2 fingers, down from the eyes. */
const marks = (x: Brush) =>
  twice(x, () => {
    fill(x, "M812 404 L850 404 L842 596 L826 640 Z", "#c0143c");
    fill(x, "M880 398 L914 388 L892 540 L878 566 Z", "#c0143c");
  });
const scratches = (x: Brush, { skin }: Look) => {
  trace(x, "M836 470 L930 520", 7, skin[2]);
  trace(x, "M850 510 L922 548", 5, skin[2]);
  fill(x, "M330 220 C350 260 342 320 318 356 C312 310 314 260 330 220 Z", "#c8283c");
};

const canvasOf = (w: number, h: number, paint: (x: Brush) => void) => {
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
/** What is drawn onto a head, seen from the front: 24 x 28 cm around its middle. */
const drawn =
  (
    look: Look,
    wide: number,
    mouth: (x: Brush, look: Look) => void,
    extra?: (x: Brush, look: Look) => void,
  ) =>
  () =>
    canvasOf(1024, 1024, (x) => {
      x.translate(512, 512);
      x.scale(4.267 * 0.158, 3.657 * 0.158);
      x.translate(-600, -412);
      extra?.(x, look);
      noses(x, look);
      mouth(x, look);
      glare(x, look, wide);
    });
export const faces = [
  ["fierce", drawn(hero, 0, clench(0), scratches)],
  ["roar", drawn(hero, 0.2, roar, scratches)],
  ["burning", drawn(burning, 0, clench(0), scratches)],
  ["blaze", drawn(burning, 0.2, roar, scratches)],
  ["smirk", drawn(rival, 0, clench(16), marks)],
  ["rage", drawn(rival, 0.2, roar, marks)],
  ["shock", drawn(rival, 1, gasp, marks)],
] as const;
export type Face = (typeof faces)[number][0];

/** Sounds as a manga letters them: ゴ rumbles, ド and ン are the blow. Each about 100 x 110. */
const letters = {
  go: "M-2 34 L72 8 L102 24 L86 116 L56 104 L66 44 L10 62 Z M-8 92 L64 74 L70 100 L2 116 Z M82 -8 L97 -17 L108 12 Z M106 -16 L121 -24 L130 5 Z",
  do: "M16 -6 L50 -16 L43 118 L25 106 Z M44 26 L108 60 L88 84 L43 58 Z M66 4 L81 -6 L94 22 Z M90 -7 L105 -16 L116 12 Z",
  n: "M2 8 L24 -6 L68 32 L46 48 Z M-6 86 C54 84 94 46 112 -12 L146 10 C122 84 68 118 2 118 Z",
  mark: "M4 -16 L46 -24 L25 72 L17 72 Z M8 86 L34 81 L37 106 L13 109 Z",
};

const letter = (path: string) => () =>
  canvasOf(320, 320, (x) => {
    x.translate(54, 72);
    x.scale(1.7, 1.7);
    x.lineJoin = "miter";
    x.miterLimit = 3;
    trace(x, path, 20);
    fill(x, path, "#fff");
  });
export const letterings = [
  ["go", letter(letters.go)],
  ["do", letter(letters.do)],
  ["n", letter(letters.n)],
  ["mark", letter(letters.mark)],
] as const;
export type Lettering = (typeof letterings)[number][0];
