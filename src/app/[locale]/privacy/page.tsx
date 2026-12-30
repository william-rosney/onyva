import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { BackLink } from "../back-link";

const OWNER = "William Rosney";
const CONTACT = "privacy@wrosney.com";
/** Cloudflare requires this link from a site that hides its captcha. */
const TURNSTILE_ADDENDUM = "https://www.cloudflare.com/turnstile-privacy-policy/";

const inlineLinkClass = "font-semibold underline underline-offset-4 wrap-anywhere";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Privacy");
  return { title: `${t("title")} · Onyva` };
}

/**
 * What Onyva keeps about people. Each statement describes the code or the production setup: change
 * them together.
 */
export default async function PrivacyPage() {
  const t = await getTranslations("Privacy");
  const rich = {
    owner: OWNER,
    strong: (text: ReactNode) => <strong>{text}</strong>,
    contact: () => (
      <a href={`mailto:${CONTACT}`} className={inlineLinkClass}>
        {CONTACT}
      </a>
    ),
    addendum: (text: ReactNode) => (
      <a href={TURNSTILE_ADDENDUM} className={inlineLinkClass}>
        {text}
      </a>
    ),
  };

  return (
    <main className="mx-auto max-w-2xl p-6 md:py-12">
      <BackLink href="/">{t("home")}</BackLink>
      <h1 className="font-display mt-6 text-3xl font-extrabold text-balance">{t("title")}</h1>
      <p className="mt-4">{t("description")}</p>

      <Section title={t("responsible.title")}>
        <p>{t.rich("responsible.text", rich)}</p>
      </Section>
      <Section title={t("stored.title")}>
        <List>
          {t.rich("stored.account", rich)}
          {t.rich("stored.sessions", rich)}
          {t.rich("stored.groups", rich)}
          {t.rich("stored.limits", rich)}
          {t.rich("stored.cookies", rich)}
        </List>
        <p className="mt-3">{t("stored.visibility")}</p>
      </Section>
      <Section title={t("represented.title")}>
        <p>{t("represented.text")}</p>
      </Section>
      <Section title={t("demo.title")}>
        <p>{t("demo.text")}</p>
      </Section>
      <Section title={t("others.title")}>
        <List>
          {t.rich("others.cloudflare", rich)}
          {t.rich("others.resend", rich)}
          {t.rich("others.google", rich)}
          {t.rich("others.host", rich)}
        </List>
      </Section>
      <Section title={t("duration.title")}>
        <List>
          {t.rich("duration.sessions", rich)}
          {t.rich("duration.account", rich)}
          {t.rich("duration.backups", rich)}
        </List>
      </Section>
      <Section title={t("choices.title")}>
        <List>
          {t.rich("choices.leave", rich)}
          {t.rich("choices.delete", rich)}
          {t.rich("choices.write", rich)}
        </List>
        <p className="mt-3">{t("choices.authority")}</p>
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-2 text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

function List({ children }: { children: ReactNode[] }) {
  return (
    <ul className="grid list-disc gap-2 pl-5">
      {children.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}
