import { expect, test } from "vite-plus/test";
import { entriesOf, keyOf, splitKey } from "./docs.ts";

test("keys keep collections apart, also for equal ids", () => {
  expect(splitKey(keyOf("prs", "ex_bankdruecken"))).toEqual({
    collection: "prs",
    id: "ex_bankdruecken",
  });
  expect(splitKey("unknown/x")).toBeNull();
  expect(splitKey("prs/")).toBeNull();
  expect(splitKey("prs")).toBeNull();
});

test("entries are grouped once per docs list", () => {
  const docs = [
    { id: "exercises/a", updatedAt: 1, data: { name: "A" } },
    { id: "prs/a", updatedAt: 1, data: { best1RM: 100 } },
  ];
  const first = entriesOf(docs, "exercises");
  expect(first).toEqual([{ id: "a", fields: { name: "A" } }]);
  expect(entriesOf(docs, "exercises")).toBe(first);
  expect(entriesOf(docs, "prs")).toEqual([{ id: "a", fields: { best1RM: 100 } }]);
  expect(entriesOf(docs, "workouts")).toEqual([]);
});
