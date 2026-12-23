"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition, type SubmitEvent } from "react";
import { z } from "zod";
import { getCaptchaToken } from "@/lib/turnstile";
import { Field } from "../field";
import { afterSignIn } from "../invitations/invitation-href";
import {
  requestCode,
  SignInFailure,
  startGoogle,
  submitCode,
  type SignInError,
} from "./sign-in-request";

/** Errors shown next to the input. The others concern the whole form. */
const EMAIL_ERRORS: SignInError[] = ["emailInvalid"];
const CODE_ERRORS: SignInError[] = ["codeFormat", "codeWrong", "codeExpired", "codeLocked"];

const primary =
  "bg-ink min-h-12 rounded-full px-6 py-3 text-lg font-semibold text-white disabled:opacity-70";
const secondary = "min-h-11 underline underline-offset-4 disabled:opacity-70";

export function SignInForm({
  siteKey,
  codeMinutes,
  hasGoogle,
  googleFailed,
  invitation,
}: {
  siteKey: string;
  /** How long a code is valid. */
  codeMinutes: number;
  hasGoogle: boolean;
  googleFailed: boolean;
  /** The token of the Invitation the person came with, to go back to it once signed in. */
  invitation: string | null;
}) {
  const t = useTranslations("SignIn");
  const locale = useLocale();
  const captcha = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState("");
  /** The email the code went to, once it did. */
  const [sentTo, setSentTo] = useState<string>();
  const [error, setError] = useState<SignInError | undefined>(googleFailed ? "google" : undefined);
  const [isPending, startTransition] = useTransition();

  // The code's input replaces the email's, or the reverse. Without this, the focus is lost.
  const previousSentTo = useRef(sentTo);
  useEffect(() => {
    if (previousSentTo.current === sentTo) return;
    previousSentTo.current = sentTo;
    form.current?.querySelector("input")?.focus();
  }, [sentTo]);

  function run(action: () => Promise<void>, unexpected: SignInError) {
    setError(undefined);
    startTransition(async () => {
      try {
        await action();
      } catch (cause) {
        if (!(cause instanceof SignInFailure)) console.error(cause);
        const reason = cause instanceof SignInFailure ? cause.reason : unexpected;
        startTransition(() => setError(reason));
        if (EMAIL_ERRORS.includes(reason) || CODE_ERRORS.includes(reason)) {
          form.current?.querySelector("input")?.focus();
        }
      }
    });
  }

  function send(address: string) {
    run(async () => {
      if (!z.email().safeParse(address).success) throw new SignInFailure("emailInvalid");
      await requestCode(address, locale, await getCaptchaToken(siteKey, captcha.current!));
      startTransition(() => setSentTo(address));
    }, "sendFailed");
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;
    if (!sentTo) return send(email.trim());
    // Some mail applications add spaces when the code is copied.
    const code = String(new FormData(event.currentTarget).get("code")).replace(/\s/g, "");
    run(async () => {
      if (!/^\d{6}$/.test(code)) throw new SignInFailure("codeFormat");
      await submitCode(sentTo, code);
      // A full load, so that no page prepared for a signed-out visitor is shown again.
      window.location.replace(`/${locale}${afterSignIn(invitation)}`);
    }, "failed");
  }

  const errorIn = (names: SignInError[]) =>
    error && names.includes(error) ? t(`errors.${error}`) : undefined;
  const isFieldError = Boolean(errorIn(sentTo ? CODE_ERRORS : EMAIL_ERRORS));

  return (
    <div className="mt-8">
      {hasGoogle && !sentTo && (
        <>
          <button
            type="button"
            disabled={isPending}
            onClick={() =>
              run(
                async () => window.location.assign(await startGoogle(locale, invitation)),
                "google",
              )
            }
            className="border-ink min-h-12 w-full rounded-full border-2 px-6 py-3 text-lg font-semibold disabled:opacity-70"
          >
            {t("google")}
          </button>
          <p className="my-6 text-center">{t("or")}</p>
        </>
      )}
      <p role="status" className="mb-6 break-words empty:hidden">
        {sentTo && t("codeSent", { email: sentTo, minutes: codeMinutes })}
      </p>
      <form ref={form} onSubmit={submit} noValidate className="grid gap-6">
        {sentTo ? (
          <Field key="code" name="code" label={t("code")} error={errorIn(CODE_ERRORS)}>
            {(props) => (
              <input {...props} inputMode="numeric" autoComplete="one-time-code" required />
            )}
          </Field>
        ) : (
          <Field key="email" name="email" label={t("email")} error={errorIn(EMAIL_ERRORS)}>
            {(props) => (
              <input
                {...props}
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            )}
          </Field>
        )}
        <p role="alert" className="text-crimson font-semibold empty:hidden">
          {error && !isFieldError && t(`errors.${error}`)}
        </p>
        <button type="submit" disabled={isPending} className={primary}>
          {sentTo
            ? t(isPending ? "checking" : "submitCode")
            : t(isPending ? "sending" : "sendCode")}
        </button>
      </form>
      {sentTo && (
        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
          <button
            type="button"
            disabled={isPending}
            onClick={() => send(sentTo)}
            className={secondary}
          >
            {t("newCode")}
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={() => {
              setError(undefined);
              setSentTo(undefined);
            }}
            className={secondary}
          >
            {t("otherEmail")}
          </button>
        </div>
      )}
      <div ref={captcha} />
    </div>
  );
}
