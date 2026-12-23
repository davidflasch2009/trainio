/** The bar everything moves to: 160 beats a minute, the first one falls on the boom. */
const beat = 0.375;
export const on = (n: number) => 1.125 + n * beat;

/** When what happens, in seconds after the tap. */
export const beats = {
  strike: 0.05,
  dark: 0.5,
  hush: 1,
  boom: on(0),
  /** 2 lights chase each other across the sky and meet. */
  chase: on(1.5),
  crossings: [on(2), on(3), on(4)],
  /** Man against man, a blow on every half beat. */
  melee: on(4.5),
  blows: [5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5].map(on),
  /** Fist meets fist. */
  clash: on(10.5),
  barrage: on(12.5),
  /** Fists too fast to count, until the guard breaks. */
  flurry: [12.5, 12.75, 13, 13.25, 13.5, 13.75, 14].map(on),
  broken: on(14.25),
  kick: on(15),
  spires: [15.75, 16.25, 16.75].map(on),
  slam: on(17.75),
  rise: on(19),
  /** The ground feels him before he stands. */
  throbs: [20, 21, 21.75, 22.125].map(on),
  blaze: on(22.5),
  gaze: on(25),
  stare: on(26),
  blitz: on(27),
  hits: [27.5, 28, 28.5, 29, 29.5, 30].map(on),
  launch: on(31),
  /** The rival gathers all he has, and the hero answers. */
  charge: on(32),
  answer: on(33.5),
  fire: on(35),
  meet: on(35.5),
  surge: on(39),
  silence: on(40.5),
  nova: on(41.25),
  dive: on(44),
  smash: on(45.5),
  shatter: on(47),
  end: on(50.25),
} as const;
