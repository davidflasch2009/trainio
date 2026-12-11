import { expect, test } from "vite-plus/test";
import { appendError, errorEntry, quietError } from "./errors.ts";

test("an error entry keeps the message and the top of the stack without the host", () => {
  const err = new Error("boom");
  err.stack = "Error: boom\n    at f (https://x.io/app/main.js:1:2)\n" + "    at g\n".repeat(9);
  const e = errorEntry(err, "Aktion", "1.0", "more", 5);
  expect(e).toMatchObject({ t: 5, msg: "boom", where: "Aktion", v: "1.0", tab: "more" });
  expect(e.stack.split("\n")).toEqual([
    "Error: boom",
    "at f (main.js:1:2)",
    "at g",
    "at g",
    "at g",
    "at g",
  ]);
  expect(errorEntry({ reason: "nope" }, "", "1", "", 0).msg).toBe("nope");
  expect(errorEntry("x".repeat(400), "", "1", "", 0).msg).toHaveLength(300);
  expect(errorEntry(null, "", "1", "", 0).msg).toBe("Unknown error");
});

test("network trouble is quiet, the log keeps 30 entries", () => {
  expect(quietError("TypeError: Failed to fetch")).toBe(true);
  expect(quietError("x is undefined")).toBe(false);
  const e = errorEntry("e", "", "1", "", 0);
  expect(appendError("junk", e)).toEqual([e]);
  expect(
    appendError(
      Array.from({ length: 30 }, () => e),
      e,
    ),
  ).toHaveLength(30);
});
