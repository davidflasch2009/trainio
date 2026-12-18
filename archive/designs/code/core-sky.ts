import { contrast, mix } from "./look.ts";

/** Tag & Nacht: the sky's phases from the sun's position, estimated from the time zone. */
export const skyPhases = ["dawn", "day", "dusk", "night"] as const;
export type SkyPhase = (typeof skyPhases)[number];
export const phaseTheme: Record<SkyPhase, "light" | "dark"> = {
  dawn: "light",
  day: "light",
  dusk: "dark",
  night: "dark",
};
/** Text and secondary text per phase, as css/tokens.css has them: the sky stays readable under them. */
const ink: Record<SkyPhase, readonly [string, string]> = {
  dawn: ["#251d36", "#574c6c"],
  day: ["#0f2236", "#44607a"],
  dusk: ["#fff3ea", "#e2c6c0"],
  night: ["#eaf0fb", "#a9b6d0"],
};
const MIN = 6e4;
const HOUR = 36e5;
export const DAY = 864e5;

const places: Record<string, readonly [number, number, string]> = {
  "Europe/Vienna": [48.21, 16.37, "Wien"],
  "Europe/Berlin": [52.52, 13.4, "Berlin"],
  "Europe/Zurich": [47.38, 8.54, "Zürich"],
  "Europe/Busingen": [47.7, 8.69, "Büsingen"],
  "Europe/Vaduz": [47.14, 9.52, "Vaduz"],
  "Europe/Luxembourg": [49.61, 6.13, "Luxemburg"],
  "Europe/Rome": [41.9, 12.5, "Rom"],
  "Europe/Paris": [48.86, 2.35, "Paris"],
  "Europe/Amsterdam": [52.37, 4.9, "Amsterdam"],
  "Europe/Brussels": [50.85, 4.35, "Brüssel"],
  "Europe/London": [51.51, -0.13, "London"],
  "Europe/Dublin": [53.35, -6.26, "Dublin"],
  "Europe/Madrid": [40.42, -3.7, "Madrid"],
  "Europe/Lisbon": [38.72, -9.14, "Lissabon"],
  "Europe/Prague": [50.08, 14.44, "Prag"],
  "Europe/Bratislava": [48.15, 17.11, "Bratislava"],
  "Europe/Budapest": [47.5, 19.04, "Budapest"],
  "Europe/Ljubljana": [46.06, 14.51, "Ljubljana"],
  "Europe/Zagreb": [45.81, 15.98, "Zagreb"],
  "Europe/Warsaw": [52.23, 21.01, "Warschau"],
  "Europe/Copenhagen": [55.68, 12.57, "Kopenhagen"],
  "Europe/Stockholm": [59.33, 18.07, "Stockholm"],
  "Europe/Oslo": [59.91, 10.75, "Oslo"],
  "Europe/Helsinki": [60.17, 24.94, "Helsinki"],
  "Europe/Athens": [37.98, 23.73, "Athen"],
  "Europe/Istanbul": [41.01, 28.98, "Istanbul"],
  "America/New_York": [40.71, -74.01, "New York"],
  "America/Chicago": [41.88, -87.63, "Chicago"],
  "America/Los_Angeles": [34.05, -118.24, "Los Angeles"],
};
export type Place = { lat: number; lng: number; name: string };
/** Where the sun is computed for: the time zone's city, else latitude 48° and the longitude of the
 *  zone's January offset (15° an hour). */
export const placeOf = (zone: string, januaryOffsetMinutes: number): Place => {
  const p = places[zone];
  return p
    ? { lat: p[0], lng: p[1], name: p[2] }
    : { lat: 48, lng: (-januaryOffsetMinutes / 60) * 15, name: "" };
};

const RAD = Math.PI / 180;
const J1970 = 2440588;
const J2000 = 2451545;
/** Sunrise, sunset and the noon elevation for the day around `ms` (sun's rim −0.833°, refraction included). */
export function sunTimes(ms: number, lat: number, lng: number) {
  const lw = -lng * RAD;
  const phi = lat * RAD;
  const d = ms / DAY - 0.5 + J1970 - J2000;
  const n = Math.round(d - 0.0009 - lw / (2 * Math.PI));
  const ds = 0.0009 + lw / (2 * Math.PI) + n;
  const M = RAD * (357.5291 + 0.98560028 * ds);
  const L =
    M +
    RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) +
    RAD * 102.9372 +
    Math.PI;
  const dec = Math.asin(Math.sin(L) * Math.sin(RAD * 23.4397));
  const eq = 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
  const noon = J2000 + ds + eq;
  const elev = 90 - Math.abs(lat - dec / RAD);
  const cosW =
    (Math.sin(-0.833 * RAD) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
  if (!(cosW > -1 && cosW < 1)) return null;
  const set = J2000 + 0.0009 + (Math.acos(cosW) + lw) / (2 * Math.PI) + n + eq;
  const toMs = (j: number) => (j + 0.5 - J1970) * DAY;
  return { rise: toMs(2 * noon - set), set: toMs(set), elev };
}

export const dayStart = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
/** Robust across 23- and 25-hour days. */
const nextDay = (d0: number) => dayStart(d0 + 36 * HOUR);
const prevDay = (d0: number) => dayStart(d0 - 12 * HOUR);

export type Schedule = Record<SkyPhase | "rise" | "set" | "elev", number>;
/** A day's phases: dawn from 45 min before sunrise, day from 60 min after it, dusk from 50 min
 *  before sunset, night from 45 min after it. */
export function schedule(d0: number, place: Place): Schedule {
  const t = sunTimes(d0 + 12 * HOUR, place.lat, place.lng) ?? {
    rise: d0 + 6.5 * HOUR,
    set: d0 + 18 * HOUR,
    elev: 30,
  };
  const s = {
    rise: t.rise,
    set: t.set,
    elev: t.elev,
    dawn: t.rise - 45 * MIN,
    day: t.rise + 60 * MIN,
    dusk: t.set - 50 * MIN,
    night: t.set + 45 * MIN,
  };
  if (s.day > s.dusk) s.day = s.dusk = (s.rise + s.set) / 2;
  return s;
}

/** The phase at `t`, its bounds a–b and the position 0–4 (phase + share) along the sky's colours. */
export function skyState(t: number, place: Place) {
  const d0 = dayStart(t);
  const s = schedule(d0, place);
  const [ph, a, b]: [SkyPhase, number, number] =
    t < s.dawn
      ? ["night", schedule(prevDay(d0), place).night, s.dawn]
      : t < s.day
        ? ["dawn", s.dawn, s.day]
        : t < s.dusk
          ? ["day", s.day, s.dusk]
          : t < s.night
            ? ["dusk", s.dusk, s.night]
            : ["night", s.night, schedule(nextDay(d0), place).dawn];
  const f = b > a ? (t - a) / (b - a) : 0;
  return { ph, a, b, f, pos: skyPhases.indexOf(ph) + f, s, d0 };
}

/** The moon's age 0–1 (0 new, .5 full) from the new moon of 6 January 2000. */
const moonAge = (t: number) => ((((t / DAY + 2440587.5 - 2451550.1) / 29.530588853) % 1) + 1) % 1;
export const moonNames = [
  "new",
  "waxingCrescent",
  "firstQuarter",
  "waxing",
  "full",
  "waning",
  "lastQuarter",
  "waningCrescent",
] as const;
export function moonInfo(t: number) {
  const p = moonAge(t);
  const pct = Math.round(((1 - Math.cos(2 * Math.PI * p)) / 2) * 100);
  const name: (typeof moonNames)[number] =
    p < 0.03 || p > 0.97
      ? "new"
      : p < 0.22
        ? "waxingCrescent"
        : p < 0.28
          ? "firstQuarter"
          : p < 0.47
            ? "waxing"
            : p < 0.53
              ? "full"
              : p < 0.72
                ? "waning"
                : p < 0.78
                  ? "lastQuarter"
                  : "waningCrescent";
  return { p, pct, name };
}
/** The lit part as an SVG path (circle r around 0,0): the outer half and the terminator as a half ellipse. */
export function moonPath(p: number, r = 18) {
  const rx = (r * Math.abs(Math.cos(2 * Math.PI * p))).toFixed(2);
  const waxing = p < 0.5;
  const crescent = p < 0.25 || p > 0.75;
  return `M0 ${-r}A${r} ${r} 0 0 ${waxing ? 1 : 0} 0 ${r}A${rx} ${r} 0 0 ${waxing === crescent ? 0 : 1} 0 ${-r}Z`;
}

type Colors = {
  top: string;
  up: string;
  low: string;
  hor: string;
  far: string;
  near: string;
  cloud: string;
  stars: number;
};
/** The sky's colours along the position 0–4 (.43 sunrise, 2.53 sunset): gradient top to horizon,
 *  far and near hills, clouds, stars 0–1. */
const K: readonly (readonly [number, Colors])[] = [
  [
    0,
    {
      top: "#26336b",
      up: "#56578f",
      low: "#b9809f",
      hor: "#f0a48e",
      far: "#4c4a80",
      near: "#2d2b58",
      cloud: "#a98aae",
      stars: 0.45,
    },
  ],
  [
    0.43,
    {
      top: "#5670b6",
      up: "#a197cd",
      low: "#f0adbb",
      hor: "#ffd0a4",
      far: "#8c86b8",
      near: "#5d5890",
      cloud: "#ffd9df",
      stars: 0,
    },
  ],
  [
    1,
    {
      top: "#5b95dc",
      up: "#93bdea",
      low: "#cbe1f5",
      hor: "#f4e8dc",
      far: "#9ab2d0",
      near: "#7895bb",
      cloud: "#ffffff",
      stars: 0,
    },
  ],
  [
    1.5,
    {
      top: "#3f8ae2",
      up: "#6daff0",
      low: "#a6d2f8",
      hor: "#e0f0ff",
      far: "#a6c0dc",
      near: "#83a1c6",
      cloud: "#ffffff",
      stars: 0,
    },
  ],
  [
    2,
    {
      top: "#4a78c0",
      up: "#9da5cf",
      low: "#f0c39e",
      hor: "#ffcf8c",
      far: "#9a9cbc",
      near: "#6c7097",
      cloud: "#ffe6c8",
      stars: 0,
    },
  ],
  [
    2.53,
    {
      top: "#33296b",
      up: "#853d84",
      low: "#e2606a",
      hor: "#ff9d4f",
      far: "#58345f",
      near: "#301c43",
      cloud: "#f08a86",
      stars: 0.05,
    },
  ],
  [
    3,
    {
      top: "#121640",
      up: "#2b2263",
      low: "#5b356e",
      hor: "#974c69",
      far: "#271b45",
      near: "#150f2a",
      cloud: "#4d3a6a",
      stars: 0.65,
    },
  ],
  [
    3.5,
    {
      top: "#04070f",
      up: "#08122a",
      low: "#0f1f3d",
      hor: "#19294b",
      far: "#0d1630",
      near: "#060b1c",
      cloud: "#1c2747",
      stars: 1,
    },
  ],
];
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export function skyColors(pos: number): Colors {
  const at = ((pos % 4) + 4) % 4;
  let i = K.length - 1;
  while (i > 0 && (K[i]?.[0] ?? 0) > at) i--;
  const [p0, A] = K[i] ?? K[0] ?? [0, null];
  const [p1, B] = K[(i + 1) % K.length] ?? K[0] ?? [0, null];
  if (!A || !B) throw new Error("no sky colours");
  const span = (p1 > p0 ? p1 : p1 + 4) - p0;
  const k = span ? (at - p0) / span : 0;
  return {
    top: mix(A.top, B.top, k),
    up: mix(A.up, B.up, k),
    low: mix(A.low, B.low, k),
    hor: mix(A.hor, B.hor, k),
    far: mix(A.far, B.far, k),
    near: mix(A.near, B.near, k),
    cloud: mix(A.cloud, B.cloud, k),
    stars: lerp(A.stars, B.stars, k),
  };
}
/** Sky behind text, mixed toward white (light phases) or night blue (dark) until the text reads on
 *  it; strict (upper sky, under titles): 7:1 and 4.5:1, else 4.5:1 and 3:1. */
export function legible(c: string, ph: SkyPhase, strict: boolean) {
  const [text, dim] = ink[ph];
  const toward = phaseTheme[ph] === "light" ? "#ffffff" : "#05070f";
  const need = strict ? [7, 4.5] : [4.5, 3];
  let out = c;
  for (
    let k = 0.04;
    k <= 1 && (contrast(text, out) < (need[0] ?? 0) || contrast(dim, out) < (need[1] ?? 0));
    k += 0.04
  )
    out = mix(c, toward, k);
  return out;
}
/** Height in the sky (vh from the top) for the share p of the arc: 84 is the horizon behind the hills. */
const arcY = (p: number, h: number) => 84 - 70 * h * Math.sin(Math.PI * clamp(p, -0.12, 1.12));

/** Everything the sky at `t` is made of. */
export function skyAt(t: number, place: Place) {
  const st = skyState(t, place);
  const { ph, s } = st;
  const c = skyColors(st.pos);
  const dark = phaseTheme[ph] === "dark";
  const sky = {
    top: legible(c.top, ph, true),
    up: legible(c.up, ph, true),
    low: legible(c.low, ph, false),
    hor: legible(c.hor, ph, false),
    far: legible(c.far, ph, false),
    near: legible(c.near, ph, false),
    cloud: legible(c.cloud, ph, false),
    stars: dark ? c.stars : c.stars * 0.5,
  };
  const p = (t - s.rise) / (s.set - s.rise);
  const h = clamp(s.elev / 62, 0.32, 1);
  const lift = Math.sin(Math.PI * clamp(p, 0, 1));
  const sun = {
    x: 8 + 84 * clamp(p, -0.1, 1.1),
    y: arcY(p, h),
    o: p > -0.12 && p < 1.12 ? 1 : 0,
    col: mix("#ffa560", "#fff6dc", clamp(lift * 2.2, 0, 1)),
  };
  const night =
    t >= s.set
      ? [s.set, schedule(nextDay(st.d0), place).rise]
      : [schedule(prevDay(st.d0), place).set, s.rise];
  const [from = 0, to = 1] = night;
  const q = (t - from) / (to - from);
  const mi = moonInfo(t);
  const moon = {
    x: 10 + 80 * q,
    y: 30 - 20 * Math.sin(Math.PI * clamp(q, 0, 1)),
    o: mi.pct < 3 ? 0 : clamp(sky.stars * 1.6, 0, 1),
    p: mi.p,
  };
  const low = 1 - lift;
  const glow = sun.o
    ? {
        x: sun.x,
        y: sun.y,
        col: legible(mix(sun.col, dark ? "#ff6a3a" : "#ffe9c4", low * 0.6), ph, false),
        a: dark ? 0.5 * low + 0.1 : 0.35 + 0.3 * low,
      }
    : { x: moon.x, y: moon.y, col: legible("#3a4c80", ph, false), a: 0.35 * moon.o };
  return { st, ph, sky, sun, moon, glow, cloudA: dark ? 0.45 : ph === "dawn" ? 0.75 : 0.9 };
}

/** The day's colour band for the settings: 49 stops over 24 hours. */
export const stripStops = (d0: number, place: Place) =>
  Array.from({ length: 49 }, (_, i) => {
    const c = skyColors(skyState(d0 + (i * DAY) / 48, place).pos);
    return `${mix(c.up, c.low, 0.5)} ${((i / 48) * 100).toFixed(1)}%`;
  });
