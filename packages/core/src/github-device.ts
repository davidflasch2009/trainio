import { text } from "./json.ts";

/** GitHub's device flow: an app without a client secret gets a token once the user enters a code on github.com. */
export const deviceCodeUrl = "https://github.com/login/device/code";
export const tokenUrl = "https://github.com/login/oauth/access_token";
export const deviceGrant = "urn:ietf:params:oauth:grant-type:device_code";

export type DeviceCode = {
  deviceCode: string;
  userCode: string;
  uri: string;
  interval: number;
  expiresIn: number;
};

const field = (v: unknown, k: string): unknown =>
  typeof v === "object" && v !== null ? Reflect.get(v, k) : undefined;
const seconds = (v: unknown, fallback: number) => (typeof v === "number" && v > 0 ? v : fallback);

/** The answer to the device code request, or null when GitHub refused it (`error` says why). */
export function deviceCodeOf(v: unknown): DeviceCode | null {
  const deviceCode = text(field(v, "device_code"));
  const userCode = text(field(v, "user_code"));
  if (!deviceCode || !userCode) return null;
  return {
    deviceCode,
    userCode,
    uri: text(field(v, "verification_uri")) || "https://github.com/login/device",
    interval: seconds(field(v, "interval"), 5),
    expiresIn: seconds(field(v, "expires_in"), 900),
  };
}

export type Poll = { token: string } | { wait: number } | { error: string };

/** What one answer of the token endpoint means: the token, poll again after `wait` seconds, or give up. */
export function pollStep(v: unknown, interval: number): Poll {
  const token = text(field(v, "access_token"));
  if (token) return { token };
  const error = text(field(v, "error"));
  if (error === "authorization_pending") return { wait: interval };
  if (error === "slow_down") return { wait: seconds(field(v, "interval"), interval + 5) };
  return { error: error || "unknown" };
}
