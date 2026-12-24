/** The token in an address, or null for anything that does not look like one. */
export const readToken = (value: string | string[] | undefined): string | null =>
  typeof value === "string" && /^[\w-]{1,64}$/.test(value) ? value : null;

/** The page an Invitation link opens. The link has no language: each person gets their own. */
export const invitationHref = (token: string) => `/invitations/${token}`;

/** The sign-in page, which only remembers a token, so it can never lead to another site. */
export const signInHref = (invitation: string | null) =>
  invitation ? `/sign-in?invitation=${invitation}` : "/sign-in";

/** Where to go once signed in: back to the Invitation, or home, which is empty. */
export const afterSignIn = (invitation: string | null) =>
  invitation ? invitationHref(invitation) : "";
