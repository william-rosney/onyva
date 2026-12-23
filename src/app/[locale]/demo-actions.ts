"use server";

import { hasLocale } from "next-intl";
import { isTimezone } from "@/lib/zoned-time";
import { routing } from "@/i18n/routing";
import { openDemoGroup } from "@/server/access";
import { getSession } from "@/server/auth/session";
import { getDb } from "@/server/db/client";

/** Opens the visitor's Demo Group. Returns null when they first need an anonymous session. */
export async function openDemo(input: {
  locale: string;
  timezone: string;
}): Promise<{ groupId: string } | null> {
  const session = await getSession();
  if (!session) return null;
  return openDemoGroup(
    getDb(),
    { userId: session.user.id, sessionExpiresAt: session.session.expiresAt },
    {
      locale: hasLocale(routing.locales, input.locale) ? input.locale : routing.defaultLocale,
      timezone: isTimezone(input.timezone) ? input.timezone : "Europe/Paris",
    },
  );
}
