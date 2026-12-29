/** A link that brings someone into a Group: the Invitation, or the place of a Represented Member. */
export type GroupLink = { kind: "invitation" | "takeover"; token: string };

const pages = { invitation: "/invitations", takeover: "/takeovers" };

/** The token in an address, or null for anything that does not look like one. */
const readToken = (value: string | string[] | undefined): string | null =>
  typeof value === "string" && /^[\w-]{1,64}$/.test(value) ? value : null;

/** The page a link opens. It has no language: each person gets their own. */
export const groupLinkHref = ({ kind, token }: GroupLink) => `${pages[kind]}/${token}`;

/** The sign-in page, which only remembers a token, so it can never lead to another site. */
export const signInHref = (link: GroupLink | null) =>
  link ? `/sign-in?${link.kind}=${link.token}` : "/sign-in";

/** The link that `signInHref` remembers, if any. */
export function readGroupLink(
  searchParams: Record<string, string | string[] | undefined>,
): GroupLink | null {
  for (const kind of ["invitation", "takeover"] as const) {
    const token = readToken(searchParams[kind]);
    if (token) return { kind, token };
  }
  return null;
}

/** Where to go once signed in: back to the link, or home, which is empty. */
export const afterSignIn = (link: GroupLink | null) => (link ? groupLinkHref(link) : "");
