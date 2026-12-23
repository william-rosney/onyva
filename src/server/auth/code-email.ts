import { createTranslator, type Locale } from "next-intl";
import { createTransport } from "nodemailer";
import type { Env } from "@/config/env";
import en from "../../../messages/en.json";
import fr from "../../../messages/fr.json";

export const CODE_MINUTES = 5;

export type CodeEmail = { email: string; code: string; locale: Locale };
export type SendCode = (message: CodeEmail) => Promise<void>;

const messages = { en, fr };

export function writeCodeEmail({ code, locale }: Omit<CodeEmail, "email">) {
  const t = createTranslator({ locale, messages: messages[locale], namespace: "CodeEmail" });
  return {
    subject: t("subject", { code }),
    text: [t("code", { code }), t("expiry", { minutes: CODE_MINUTES }), t("ignore")].join("\n\n"),
  };
}

export function createCodeSender(env: Pick<Env, "SMTP_URL" | "EMAIL_FROM">): SendCode {
  // The person is waiting in front of the form: fail well before the two minutes of the default.
  const transport = createTransport({
    url: env.SMTP_URL,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 10_000,
  });
  return async ({ email, ...content }) => {
    await transport.sendMail({ from: env.EMAIL_FROM, to: email, ...writeCodeEmail(content) });
  };
}
