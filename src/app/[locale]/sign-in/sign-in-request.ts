import type messages from "../../../../messages/en.json";
import { afterSignIn, signInHref } from "../invitations/invitation-href";

export type SignInError = keyof (typeof messages)["SignIn"]["errors"];

/** Something the person can be told about, as opposed to an unexpected failure. */
export class SignInFailure extends Error {
  constructor(readonly reason: SignInError) {
    super(reason);
  }
}

async function post(path: string, body: object, headers: Record<string, string> = {}) {
  return fetch(`/api/auth${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

export async function requestCode(email: string, locale: string, captchaToken: string) {
  const response = await post(
    "/email-otp/send-verification-otp",
    { email, type: "sign-in" },
    { "x-captcha-response": captchaToken, "x-locale": locale },
  );
  if (response.ok) return;
  if (response.status === 429) throw new SignInFailure("tooMany");
  const { code } = await response.json().catch(() => ({}));
  throw new SignInFailure(code === "INVALID_EMAIL" ? "emailInvalid" : "sendFailed");
}

const CODE_ERRORS: Record<string, SignInError> = {
  INVALID_OTP: "codeWrong",
  OTP_EXPIRED: "codeExpired",
  TOO_MANY_ATTEMPTS: "codeLocked",
};

export async function submitCode(email: string, code: string) {
  const response = await post("/sign-in/email-otp", { email, otp: code });
  if (response.ok) return;
  if (response.status === 429) throw new SignInFailure("tooMany");
  const { code: error } = await response.json().catch(() => ({}));
  throw new SignInFailure(CODE_ERRORS[error] ?? "failed");
}

/** Returns Google's address, where the person continues. `invitation` is the one they came with. */
export async function startGoogle(locale: string, invitation: string | null): Promise<string> {
  const response = await post("/sign-in/social", {
    provider: "google",
    callbackURL: `/${locale}${afterSignIn(invitation)}`,
    errorCallbackURL: `/${locale}${signInHref(invitation)}`,
    disableRedirect: true,
  });
  if (response.status === 429) throw new SignInFailure("tooMany");
  if (!response.ok) throw new SignInFailure("google");
  return (await response.json()).url;
}

export async function signOut() {
  const response = await post("/sign-out", {});
  if (!response.ok) throw new Error(`Signing out failed: ${response.status}`);
}
