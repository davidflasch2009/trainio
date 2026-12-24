import type { Fields } from "./docs.ts";
import type { GithubCall } from "./github-device.ts";
import type { Stored } from "./store.ts";

/** What the phone app hands the page before it starts: every doc, the small values the page keeps
 *  in `localStorage`, and whether notifications are allowed. */
export type Boot = { docs: unknown[]; values: Record<string, string>; notify: boolean };

export type SharedFile = { name: string; type: string; base64: string };

/** What the page asks the phone for and gets an answer to. */
export type Request =
  | { type: "save"; docs: Stored<Fields>[] }
  | { type: "clear" }
  | { type: "share"; title: string; text: string; file: SharedFile | null }
  | { type: "copy"; text: string }
  | { type: "permit" }
  | { type: "signIn" }
  | { type: "github"; call: GithubCall };

/** What the page tells the phone. */
export type Notice =
  | { type: "value"; key: string; value: string | null }
  | { type: "vibrate"; pattern: number[] }
  | { type: "awake"; on: boolean }
  | { type: "look"; background: string; dark: boolean }
  | { type: "open"; url: string }
  | { type: "reload" }
  | { type: "leave" };

export type Message = Notice | (Request & { id: number });
export type Reply = { id: number; value?: unknown; error?: string };

/** JSON that is safe inside a `<script>`. */
export const scriptJson = (json: string) => json.replaceAll("<", "\\u003c");
