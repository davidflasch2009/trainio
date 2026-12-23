import { expect, test } from "vite-plus/test";
import { deviceCodeOf, pollStep } from "./github-device.ts";

test("deviceCodeOf reads GitHub's answer and refuses an error", () => {
  expect(
    deviceCodeOf({
      device_code: "d",
      user_code: "ABCD-1234",
      verification_uri: "https://github.com/login/device",
      interval: 5,
      expires_in: 899,
    }),
  ).toEqual({
    deviceCode: "d",
    userCode: "ABCD-1234",
    uri: "https://github.com/login/device",
    interval: 5,
    expiresIn: 899,
  });
  expect(deviceCodeOf({ error: "device_flow_disabled" })).toBeNull();
  expect(deviceCodeOf(null)).toBeNull();
});

test("pollStep waits while pending, slows down when told and stops on the token or an error", () => {
  expect(pollStep({ error: "authorization_pending" }, 5)).toEqual({ wait: 5 });
  expect(pollStep({ error: "slow_down", interval: 10 }, 5)).toEqual({ wait: 10 });
  expect(pollStep({ error: "slow_down" }, 5)).toEqual({ wait: 10 });
  expect(pollStep({ access_token: "gho_x", token_type: "bearer" }, 5)).toEqual({ token: "gho_x" });
  expect(pollStep({ error: "expired_token" }, 5)).toEqual({ error: "expired_token" });
  expect(pollStep({ error: "access_denied" }, 5)).toEqual({ error: "access_denied" });
  expect(pollStep("oops", 5)).toEqual({ error: "unknown" });
});
