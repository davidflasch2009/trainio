export type ErrorEntry = {
  t: number;
  msg: string;
  stack: string;
  where: string;
  v: string;
  tab: string;
};

const field = (err: unknown, key: "message" | "reason" | "stack") =>
  typeof err === "object" && err !== null && key in err ? Reflect.get(err, key) : undefined;

/** One line of the error log: the message, the top of the stack without the host, version and tab. */
export function errorEntry(
  err: unknown,
  where: string,
  version: string,
  tab: string,
  now: number,
): ErrorEntry {
  const msg = String(field(err, "message") || field(err, "reason") || err || "Unknown error").slice(
    0,
    300,
  );
  const stack = String(field(err, "stack") ?? "")
    .split("\n")
    .slice(0, 6)
    .map((l) => l.trim().replaceAll(/https?:\/\/[^\s)]+\//g, ""))
    .join("\n");
  return { t: now, msg, stack, where, v: version, tab };
}

/** Network, offline and cloud aborts are only logged, not shown as an error. */
export const quietError = (msg: string) =>
  /network|offline|failed to fetch|load failed|unavailable|deadline|ResizeObserver|Script error|client is offline|Diagramme brauchen|Script konnte nicht geladen/i.test(
    msg,
  );

/** The log keeps the newest 30 entries; anything unreadable counts as empty. */
export const appendError = (stored: unknown, entry: ErrorEntry): ErrorEntry[] => [
  ...(Array.isArray(stored) ? stored.slice(-29) : []),
  entry,
];
