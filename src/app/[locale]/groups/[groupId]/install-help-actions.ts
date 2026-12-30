"use server";

import { cookies } from "next/headers";
import { INSTALL_HELP_COOKIE } from "./install-help-cookie";

/** Set by the server, as Safari soon deletes what a script stores. */
export async function hideInstallHelp() {
  (await cookies()).set(INSTALL_HELP_COOKIE, "hidden", {
    maxAge: 365 * 24 * 60 * 60,
    httpOnly: true,
    sameSite: "lax",
  });
}
