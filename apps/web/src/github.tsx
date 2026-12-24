import { app } from "@trainio/core/app";
import {
  codeCall,
  deviceCodeOf,
  pollStep,
  tokenCall,
  type DeviceCode,
  type Poll,
} from "@trainio/core/github-device";
import { useEffect } from "react";
import type { device } from "./device.ts";
import { Modal, openDialog, type Dialog } from "./dialogs.tsx";
import { t } from "./ui.tsx";

type Phone = NonNullable<typeof device>;
type Outcome = Exclude<Poll, { wait: number }>;
const clientId = app.githubClientId;

const delay = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

/** Asks GitHub until the user has allowed the code or refused it, or it has expired. */
async function poll(
  phone: Phone,
  code: DeviceCode,
  signal: AbortSignal,
  end: number,
  wait: number,
): Promise<Outcome> {
  await delay(wait);
  if (signal.aborted) return { error: "access_denied" };
  if (Date.now() >= end) return { error: "expired_token" };
  // A request can fail while the user is in the browser and the app in the background.
  const step = await phone.github(tokenCall(clientId, code)).then(
    (answer) => pollStep(answer, wait),
    () => ({ wait }),
  );
  return "wait" in step ? poll(phone, code, signal, end, step.wait) : step;
}

function CodeDialog({
  id,
  close,
  phone,
  code,
}: Dialog<Outcome> & { phone: Phone; code: DeviceCode }) {
  useEffect(() => {
    const run = new AbortController();
    void poll(phone, code, run.signal, Date.now() + code.expiresIn * 1000, code.interval).then(
      (result) => {
        if (!run.signal.aborted) close(result);
      },
    );
    return () => run.abort();
  }, [phone, code, close]);
  return (
    <Modal
      dialog={id}
      title="GitHub"
      size="sm"
      cls="alert"
      foot={
        <div className="alert-stack">
          <button className="btn btn-secondary" data-x="cancel" onClick={() => close()}>
            {t("dialog.cancel")}
          </button>
          <button
            className="btn btn-primary"
            data-x="ok"
            onClick={() =>
              void navigator.clipboard.writeText(code.userCode).finally(() => phone.open(code.uri))
            }
          >
            {t("auth.githubOpen")}
          </button>
        </div>
      }
    >
      <p className="dim">{t("auth.githubText")}</p>
      <p className="login-code">{code.userCode}</p>
    </Modal>
  );
}

/** GitHub's token for the phone app: the user enters a code on github.com. Null when cancelled. */
export async function githubToken(phone: Phone) {
  const answer = await phone.github(codeCall(clientId)).catch(() => {
    throw new Error(t("auth.network"));
  });
  const code = deviceCodeOf(answer);
  if (!code) throw new Error(JSON.stringify(answer));
  const result = await openDialog<Outcome>(({ id, close }) => (
    <CodeDialog id={id} close={close} phone={phone} code={code} />
  ));
  if (!result) return null;
  if ("token" in result) return result.token;
  if (result.error === "access_denied") return null;
  throw new Error(result.error === "expired_token" ? t("auth.githubExpired") : result.error);
}
