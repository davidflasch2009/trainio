import Constants from "expo-constants";
import * as Google from "expo-auth-session/providers/google";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useEffectEvent } from "react";
import { Pressable, Text, View } from "react-native";
import { t } from "./i18n.ts";
import { useGitHub } from "./github.tsx";
import { Row, Section } from "./settings.tsx";
import {
  link,
  providerLabels,
  providers,
  signIn,
  signOut,
  unlink,
  useAccount,
  type Account,
  type ProviderKey,
} from "./sync.ts";
import { usePalette } from "./theme.ts";

WebBrowser.maybeCompleteAuthSession();

type ClientIds = { android?: string; ios?: string; web?: string };
const isClientIds = (v: unknown): v is ClientIds => typeof v === "object" && v !== null;
const configured: unknown = Constants.expoConfig?.extra?.googleClientIds;
/** The OAuth client IDs the Firebase console gives for the Android and iOS apps (`app.json`). */
const clientIds =
  isClientIds(configured) && (configured.android || configured.ios) ? configured : null;
const github: unknown = Constants.expoConfig?.extra?.githubClientId;
/** The client ID of the GitHub OAuth app Firebase uses, with the device flow turned on (`app.json`). */
const githubClientId = typeof github === "string" && github ? github : null;
const offered: Record<ProviderKey, boolean> = {
  google: Boolean(clientIds),
  github: Boolean(githubClientId),
};

function Button({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const c = usePalette();
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={{
        backgroundColor: c.surface2,
        borderRadius: c.radius,
        paddingHorizontal: 14,
        paddingVertical: 9,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Text style={{ color: c.text, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

type TokenButton = { label: string; onToken: (token: string) => void };

/** Google: the system's browser sheet returns an ID token for Firebase. */
function GoogleButton({ ids, label, onToken }: TokenButton & { ids: ClientIds }) {
  const [request, response, prompt] = Google.useIdTokenAuthRequest({
    ...(ids.android ? { androidClientId: ids.android } : {}),
    ...(ids.ios ? { iosClientId: ids.ios } : {}),
    ...(ids.web ? { webClientId: ids.web } : {}),
  });
  const got = useEffectEvent(onToken);
  useEffect(() => {
    const token = response?.type === "success" ? response.params.id_token : undefined;
    if (token) got(token);
  }, [response]);
  return <Button label={label} disabled={!request} onPress={() => void prompt()} />;
}

function GitHubButton({ clientId, label, onToken }: TokenButton & { clientId: string }) {
  const { start, dialog } = useGitHub(clientId, onToken);
  return (
    <>
      <Button label={label} onPress={start} />
      {dialog}
    </>
  );
}

/** The button that gets a token from this provider, or null when the app has no client ID for it. */
function TokenButton({ k, label, onToken }: TokenButton & { k: ProviderKey }) {
  if (k === "google")
    return clientIds ? <GoogleButton ids={clientIds} label={label} onToken={onToken} /> : null;
  return githubClientId ? (
    <GitHubButton clientId={githubClientId} label={label} onToken={onToken} />
  ) : null;
}

function ProviderRow({ k, user }: { k: ProviderKey; user: Account }) {
  const on = user.providers.includes(k);
  const only = on && user.providers.length < 2;
  return (
    <Row
      title={providerLabels[k]}
      sub={on ? (only ? t("auth.isOnly") : t("auth.isLinked")) : t("auth.notLinked")}
    >
      {!on ? (
        <TokenButton k={k} label={t("auth.link")} onToken={(token) => void link(k, token)} />
      ) : only ? null : (
        <Button label={t("auth.unlink")} onPress={() => unlink(k)} />
      )}
    </Row>
  );
}

/** Mehr → Konto: local mode or the account, its sync status, signing in and out. */
export function AccountSection() {
  const c = usePalette();
  const { user, pending } = useAccount();
  const canSignIn = providers.some((k) => offered[k]);
  return (
    <>
      <Section head={t("auth.account")}>
        {user ? (
          <Row title={user.name || t("auth.signedIn")} sub={user.email}>
            <View style={{ alignItems: "flex-end", gap: 6 }}>
              <Text style={{ color: c.textDim, fontSize: 12, fontWeight: "600" }}>
                {pending ? t("sync.pending") : t("sync.synced")}
              </Text>
              <Button label={t("auth.signOutOk")} onPress={signOut} />
            </View>
          </Row>
        ) : (
          <Row
            title={t("more.localMode")}
            sub={canSignIn ? t("more.signInInfo") : t("mobile.signInSetup")}
            stack={canSignIn}
          >
            {providers.map((k) => (
              <TokenButton
                key={k}
                k={k}
                label={t("auth.signInWith", { name: providerLabels[k] })}
                onToken={(token) => void signIn(k, token)}
              />
            ))}
          </Row>
        )}
      </Section>
      {user ? (
        <Section head={t("auth.methods")}>
          {providers
            .filter((k) => offered[k] || user.providers.includes(k))
            .map((k) => (
              <ProviderRow key={k} k={k} user={user} />
            ))}
        </Section>
      ) : null}
    </>
  );
}
