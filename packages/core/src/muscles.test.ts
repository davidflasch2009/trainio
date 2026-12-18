import { expect, test } from "vite-plus/test";
import { seedExercises } from "./exercises.ts";
import { exerciseRegions, groupOf, regionKeys, regionSets, volumeBand } from "./muscles.ts";

const library = new Map(seedExercises().map((e) => [e.id, e]));
const byName = (name: string) => [...library.values()].find((e) => e.name === name);

test("an exercise trains regions by its muscles, refined by its name", () => {
  expect(regionKeys).toHaveLength(36);
  expect(groupOf.get("delt_h")).toBe("Hintere Schulter");
  // incline bench: upper chest first, the middle half; front delts and triceps as helpers
  expect(Object.fromEntries(exerciseRegions(byName("Schrägbankdrücken Kurzhantel")))).toMatchObject(
    {
      brust_o: 1,
      brust_m: 0.5,
      delt_v: 0.5,
    },
  );
  // flat bench press: the middle chest, the upper and lower half
  expect(Object.fromEntries(exerciseRegions(library.get("ex_bankdruecken")))).toMatchObject({
    brust_m: 1,
    brust_o: 0.5,
    brust_u: 0.5,
  });
  expect(exerciseRegions(undefined).size).toBe(0);
});

test("the front forearm path lights up for hammer curls, not for plain curls", () => {
  expect(groupOf.get("brachioradialis")).toBe("Unterarme");
  expect(exerciseRegions(library.get("ex_curl_lh")).has("brachioradialis")).toBe(false);
  expect(exerciseRegions(library.get("ex_hammer_curl")).get("brachioradialis")).toBe(1);
});

test("weighted sets add up per region; the bands follow the research", () => {
  const sets = regionSets([{ exerciseWeightedSets: { ex_bankdruecken: 3, gone: 2 } }], (id) =>
    library.get(id),
  );
  expect(sets.get("brust_m")).toBe(3);
  expect(sets.get("brust_o")).toBe(1.5);
  expect(sets.get("waden")).toBe(0);
  expect([2, 4, 15, 25].map(volumeBand)).toEqual(["low", "effective", "high", "veryHigh"]);
});
