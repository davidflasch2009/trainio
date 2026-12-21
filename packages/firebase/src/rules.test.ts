import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collections } from "@trainio/core/docs";
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeEach, expect, test } from "vite-plus/test";

const rules = readFileSync(new URL("../../../firestore.rules", import.meta.url), "utf8");
const env = await initializeTestEnvironment({ projectId: "demo-trainio", firestore: { rules } });
beforeEach(() => env.clearFirestore());
afterAll(() => env.cleanup());

const db = (uid?: string) =>
  (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();

test("the rules list exactly the collections the apps sync", () => {
  const listed = /collection in \[([^\]]*)\]/.exec(rules)?.[1]?.match(/[a-z]+/g);
  expect(listed).toEqual([...collections]);
});

test("an account reads, writes and deletes its own docs in every collection", async () => {
  const mine = db("alice");
  await Promise.all(
    collections.map(async (c) => {
      const ref = doc(mine, "users", "alice", c, "x");
      await assertSucceeds(setDoc(ref, { name: "a" }));
      await assertSucceeds(getDoc(ref));
      await assertSucceeds(getDocs(collection(mine, "users", "alice", c)));
      await assertSucceeds(deleteDoc(ref));
    }),
  );
});

test("nobody else reaches an account's docs", async () => {
  await env.withSecurityRulesDisabled((ctx) =>
    setDoc(doc(ctx.firestore(), "users", "alice", "workouts", "w"), { name: "a" }),
  );
  await Promise.all(
    [db("bob"), db()].flatMap((other) => [
      assertFails(getDoc(doc(other, "users", "alice", "workouts", "w"))),
      assertFails(getDocs(collection(other, "users", "alice", "workouts"))),
      assertFails(setDoc(doc(other, "users", "alice", "workouts", "w"), { name: "b" })),
      assertFails(deleteDoc(doc(other, "users", "alice", "workouts", "w"))),
    ]),
  );
});

test("nothing outside users/{uid}/{collection}/{id} is open", async () => {
  const mine = db("alice");
  await assertFails(setDoc(doc(mine, "users", "alice"), { name: "a" }));
  await assertFails(setDoc(doc(mine, "users", "alice", "secrets", "x"), { name: "a" }));
  await assertFails(setDoc(doc(mine, "users", "alice", "workouts", "w", "sets", "s"), { n: 1 }));
  await assertFails(setDoc(doc(mine, "other", "x"), { name: "a" }));
  await assertFails(getDocs(collection(mine, "users")));
});
