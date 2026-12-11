import { expect, test } from "vite-plus/test";
import { keyOf, type Fields } from "./docs.ts";
import {
  attachPlan,
  batches,
  guestState,
  guestUploads,
  hasUserData,
  incoming,
  legacySync,
  withoutPersonal,
} from "./sync.ts";

const doc = (key: string, data: Fields) => ({ id: key, updatedAt: 5, data });

test("signing in wipes another account's cache and merges only a guest's data", () => {
  expect(attachPlan(guestState, "u1")).toEqual({ wipe: false, guest: true, cloudInit: false });
  const mine = { owner: "u1", cloudInit: true, mergePending: false };
  expect(attachPlan(mine, "u1")).toEqual({ wipe: false, guest: false, cloudInit: true });
  expect(attachPlan({ ...mine, mergePending: true }, "u1").guest).toBe(true);
  expect(attachPlan(mine, "u2")).toEqual({ wipe: true, guest: false, cloudInit: false });
});

test("legacy's cache tells the owner and the docs it had still to send", () => {
  const raw = JSON.stringify({
    owner: "u1",
    cloudInit: true,
    queue: [{ t: "put", c: "workouts", id: "w1" }, { t: "del" }],
  });
  expect(legacySync(raw)).toEqual({
    state: { owner: "u1", cloudInit: true, mergePending: false },
    queued: new Set(["workouts/w1"]),
  });
  expect(legacySync("{").state).toEqual(guestState);
});

test("a guest's merge takes what they recorded and leaves the seeds", () => {
  const docs = [
    doc(keyOf("exercises", "ex_bank"), { name: "Bank" }),
    doc(keyOf("exercises", "mine"), { name: "Mine", isCustom: true }),
    doc(keyOf("workouts", "w"), {}),
    doc(keyOf("prs", "ex_bank"), {}),
    doc(keyOf("meta", "settings"), {}),
  ];
  expect(hasUserData(docs)).toBe(true);
  expect(hasUserData(docs.slice(0, 1))).toBe(false);
  expect(guestUploads(docs)).toEqual([keyOf("exercises", "mine"), keyOf("workouts", "w")]);
});

test("signing out drops the personal settings and keeps the rest", () => {
  expect(withoutPersonal({ unit: "lb", displayName: "Ann", activePlanId: "p", goals: [] })).toEqual(
    { unit: "lb", displayName: "", activePlanId: "" },
  );
});

test("a snapshot never overwrites a local change still waiting to go out, nor rewrites what it has", () => {
  const pending = { id: "workouts/w", updatedAt: 9, data: { a: 1 } };
  expect(incoming(pending, "workouts/w", { a: 2 })).toBeNull();
  expect(incoming({ ...pending, seq: 1 }, "workouts/w", { a: 2, updatedAt: 3 })).toEqual({
    id: "workouts/w",
    updatedAt: 9,
    seq: 1,
    data: { a: 2, updatedAt: 3 },
  });
  const synced = { id: "workouts/w", updatedAt: 9, seq: 1, data: { a: 1, b: [{ c: 2 }] } };
  expect(incoming(synced, "workouts/w", { b: [{ c: 2 }], a: 1 })).toBeNull();
  expect(incoming(synced, "workouts/w", null)).toEqual({
    id: "workouts/w",
    updatedAt: 9,
    seq: 1,
    deleted: true,
  });
  expect(incoming(undefined, "workouts/w", null)).toBeNull();
});

test("writes go out in batches of at most 450 and about 3 MB", () => {
  const small = Array.from({ length: 900 }, () => ({ size: 10 }));
  expect(batches(small).map((b) => b.length)).toEqual([450, 450]);
  const big = Array.from({ length: 4 }, () => ({ size: 1_000_000 }));
  expect(batches(big).map((b) => b.length)).toEqual([3, 1]);
});
