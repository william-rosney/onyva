import { expect, type Browser, type Page } from "@playwright/test";
import { expectAccessible } from "./accessible";
import { arriveFromOwnAddress, groupIdOf, openDemo } from "./open-demo";
import { askForCode, readCode, signIn, test } from "./sign-in";

test.use({ timezoneId: "America/New_York" });
// People really sign in here, with the captcha and an email, and some tests open a second browser.
test.describe.configure({ timeout: 60_000 });

async function createGroup(page: Page, name: string) {
  await page.goto("/en/groups/new");
  await page.getByLabel("Name of the group").fill(name);
  await page.getByLabel("Your name").fill("Ada");
  await page.getByRole("button", { name: "Create the group" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  return groupIdOf(page.url());
}

async function createLink(page: Page) {
  await page.getByRole("link", { name: "Invite people" }).click();
  await page.getByRole("button", { name: "Create a link" }).click();
  await expect(page.getByText("The link is ready.")).toBeFocused();
  return page.getByLabel("Invitation link").inputValue();
}

/** Someone else, on their own device. */
async function newPerson(browser: Browser, baseURL?: string) {
  const context = await browser.newContext({ baseURL, locale: "en-GB" });
  const page = await context.newPage();
  await arriveFromOwnAddress(page);
  return page;
}

test("a person creates their first Group, in the timezone they choose", async ({ page, email }) => {
  await signIn(page, email);
  await expect(page.getByText("You are not in a group yet.")).toBeVisible();
  await page.getByRole("link", { name: "Create a group" }).click();
  await expect(page).toHaveTitle("Create a group · Onyva");
  await expect(page.getByLabel("Timezone")).toHaveValue("America/New_York");
  await page.getByRole("button", { name: "Create the group" }).click();
  await expect(page.getByLabel("Name of the group")).toBeFocused();
  await expect(page.getByLabel("Name of the group")).toHaveAccessibleDescription(
    "Give the group a name.",
  );
  await expectAccessible(page);

  await page.getByLabel("Name of the group").fill("Cousins");
  await page.getByLabel("Your name").fill("Ada");
  await page.getByLabel("Timezone").selectOption("Asia/Tokyo");
  await page.getByRole("button", { name: "Create the group" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cousins");
  await expect(
    page.getByText("Times are shown in the group's timezone: Asia/Tokyo."),
  ).toBeVisible();
  await expectAccessible(page);
});

test("a person switches between their Groups", async ({ page, email }) => {
  await signIn(page, email);
  await createGroup(page, "Cousins");
  await createGroup(page, "Climbers");
  await page.getByRole("link", { name: "Change group" }).click();
  await expect(page.getByRole("heading", { name: "My groups" })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("link", { name: "Cousins" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cousins");
});

test("someone opens the link, signs in and lands in the Group", async ({
  page,
  email,
  browser,
  baseURL,
  sql,
}) => {
  await signIn(page, email);
  const groupId = await createGroup(page, "Cousins");
  const link = await createLink(page);
  await expectAccessible(page);

  const guest = await newPerson(browser, baseURL);
  const guestEmail = `${crypto.randomUUID()}@example.com`;
  try {
    await guest.goto(link);
    await expect(guest).toHaveURL(/\/en\/invitations\//);
    await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Join Cousins");
    await expectAccessible(guest);
    await guest.getByRole("link", { name: "Sign in to join" }).click();
    await askForCode(guest, guestEmail);
    await guest.getByLabel("Six-digit code").fill(await readCode(guestEmail));
    await guest.getByRole("button", { name: "Sign in", exact: true }).click();

    await guest.getByRole("button", { name: "Join the group" }).click();
    await expect(guest.getByText("Enter your name.")).toBeVisible();
    await expectAccessible(guest);
    await guest.getByLabel("Your name").fill("Grace");
    await guest.getByRole("button", { name: "Join the group" }).click();
    await expect(guest).toHaveURL(new RegExp(`/en/groups/${groupId}$`));
    await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Cousins");

    // A Member does not manage the Invitation, and opening the link again leads to the Group.
    await expect(guest.getByRole("link", { name: "Invite people" })).toBeHidden();
    expect((await guest.goto(`/en/groups/${groupId}/invitation`))?.status()).toBe(404);
    await guest.goto(link);
    await expect(guest).toHaveURL(new RegExp(`/en/groups/${groupId}$`));
  } finally {
    await guest.context().close();
    await sql`delete from members where user_id in (
      select id from users where email = ${guestEmail})`;
    await sql`delete from users where email = ${guestEmail}`;
  }
});

test("an Admin copies the link, then revokes it", async ({ page, email, browser, baseURL }) => {
  await signIn(page, email);
  await createGroup(page, "Cousins");
  const link = await createLink(page);

  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copy the link" }).click();
  await expect(page.getByText("The link is copied.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

  await page.getByRole("button", { name: "Revoke the link" }).click();
  await expect(page.getByRole("button", { name: "No, keep it" })).toBeFocused();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Yes, revoke it" }).click();
  await expect(page.getByText("The link is revoked.")).toBeFocused();
  await expect(page.getByRole("button", { name: "Create a link" })).toBeVisible();

  const guest = await newPerson(browser, baseURL);
  await guest.goto(link);
  await expect(guest.getByText("The link has expired or was revoked.")).toBeVisible();
  await expectAccessible(guest);
  await guest.context().close();
});

test("an expired link is refused, even to someone about to join", async ({ page, email, sql }) => {
  const [group] = await sql<{ id: string }[]>`
    insert into groups (name, timezone) values ('Cousins', 'Europe/Paris') returning id`;
  const token = crypto.randomUUID();
  const setExpiry = (interval: string) => sql`
    insert into invitations (group_id, token, expires_at)
    values (${group!.id}, ${token}, now() + ${interval}::interval)
    on conflict (group_id) do update set expires_at = excluded.expires_at`;
  try {
    await setExpiry("1 hour");
    await signIn(page, email);
    await page.goto(`/fr/invitations/${token}`);
    await page.getByLabel("Votre nom").fill("Ada");
    await setExpiry("-1 hour");
    await page.getByRole("button", { name: "Rejoindre le groupe" }).click();
    await expect(page.getByText("Ce lien a expiré ou a été révoqué.")).toBeVisible();
    await expect(page.getByLabel("Votre nom")).toHaveValue("Ada");
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Cette invitation ne fonctionne plus",
    );
  } finally {
    await sql`delete from groups where id = ${group!.id}`;
  }
});

test("a demo offers no Invitation, and its visitor cannot create a Group", async ({ page }) => {
  const url = await openDemo(page);
  await expect(page.getByRole("link", { name: "Invite people" })).toBeHidden();
  expect((await page.goto(`${url}/invitation`))?.status()).toBe(404);
  await page.goto("/en/groups/new");
  await expect(page).toHaveURL(/\/en\/sign-in$/);
});

test("Google brings the person back to the Invitation", async ({ page }) => {
  await arriveFromOwnAddress(page);
  await page.route("https://accounts.google.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>Google</title>" }),
  );
  await page.goto("/en/sign-in?invitation=some-token");
  const started = page.waitForRequest("**/api/auth/sign-in/social");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  expect((await started).postDataJSON()).toMatchObject({
    callbackURL: "/en/invitations/some-token",
  });
  await expect(page).toHaveURL(/^https:\/\/accounts\.google\.com\//);

  // The person refuses, and does not lose the Invitation.
  const state = new URL(page.url()).searchParams.get("state");
  await page.goto(`/api/auth/callback/google?error=access_denied&state=${state}`);
  await expect(page).toHaveURL(/\/en\/sign-in\?invitation=some-token&error=/);
  await expect(page.getByText("Signing in with Google did not work.")).toBeVisible();
});
