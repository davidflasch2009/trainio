import type { NativeIntent } from "expo-router";

/** Google's sign-in returns to `app.trainio:/oauthredirect`, which `expo-auth-session` reads; it is no screen. */
export const redirectSystemPath: NonNullable<NativeIntent["redirectSystemPath"]> = ({
  path,
  initial,
}) => (/^app\.trainio:\/+oauthredirect/.test(path) ? (initial ? "/" : null) : path);
