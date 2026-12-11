import Constants from "expo-constants";
import * as Google from "expo-auth-session/providers/google";
import * as WebBrowser from "expo-web-browser";
import { useEffect } from "react";
import { Pressable, Text, View } from "react-native";
import { t } from "./i18n.ts";
import { Row, Section } from "./settings.tsx";
import { signInWithGoogle, signOut, useAccount } from "./sync.ts";
import { usePalette } from "./theme.ts";

WebBrowser.maybeCompleteAuthSession();

type ClientIds = { android?: string; ios?: string; web?: string };
const isClientIds = (v: unknown): v is ClientIds => typeof v === "object" && v !== null;
const configured: unknown = Constants.expoConfig?.extra?.googleClientIds;
/** The OAuth client IDs the Firebase console gives for the Android and iOS apps (`app.json`). */
const clientIds =
  isClientIds(configured) && (configured.android || configured.ios) ? configured : null;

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

/** Signing in with Google: the system's browser sheet returns an ID token for Firebase. */
function GoogleSignIn({ ids }: { ids: ClientIds }) {
  const [request, response, prompt] = Google.useIdTokenAuthRequest({
    ...(ids.android ? { androidClientId: ids.android } : {}),
    ...(ids.ios ? { iosClientId: ids.ios } : {}),
    ...(ids.web ? { webClientId: ids.web } : {}),
  });
  useEffect(() => {
    const token = response?.type === "success" ? response.params.id_token : undefined;
    if (token) void signInWithGoogle(token);
  }, [response]);
  return (
    <Button
      label={t("auth.signInWith", { name: "Google" })}
      disabled={!request}
      onPress={() => void prompt()}
    />
  );
}

/** Mehr → Konto: local mode or the account, its sync status, signing in and out. */
export function AccountSection() {
  const c = usePalette();
  const { user, pending } = useAccount();
  return (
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
          sub={clientIds ? t("more.signInInfo") : t("mobile.signInSetup")}
        >
          {clientIds ? <GoogleSignIn ids={clientIds} /> : null}
        </Row>
      )}
    </Section>
  );
}
