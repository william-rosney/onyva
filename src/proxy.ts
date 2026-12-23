import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

/** Sends visitors to their language. API routes, Next.js internals and files are left alone. */
export default createMiddleware(routing);

export const config = { matcher: "/((?!api|_next|_vercel|.*\\..*).*)" };
