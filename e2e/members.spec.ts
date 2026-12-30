import { expect, type Page } from "@playwright/test";
import type { Sql } from "postgres";
import { addDays, dayOf } from "../src/lib/calendar";
import { expectAccessible } from "./accessible";
import { followGroupLink } from "./group-menu";
import { groupIdOf, openDemo, viewAs } from "./open-demo";
import { createGroup, deletePerson, newPerson, signInHere } from "./people";
import { signIn, test } from "./sign-in";

test.use({ timezoneId: "Europe/Paris" });
// People really sign in here, with the captcha and an email, and some tests open a second browser.
test.describe.configure({ timeout: 60_000 });

const member = (page: Page, name: string) =>
  page.getByRole("list", { name: "Members" }).getByRole("listitem").filter({ hasText: name });
const answers = (page: Page, name: string) =>
  page.getByRole("region", { name: new RegExp(`^${name} \\(`) });

async function openMembers(page: Page) {
  await followGroupLink(page, "Members");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Members");
}

async function openMember(page: Page, name: string) {
  await member(page, name).getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
}

/** Adds a Represented Member from the Calendar, then opens their page. */
async function addRepresented(page: Page, name: string) {
  await openMembers(page);
  await page.getByRole("link", { name: "Add someone without an account" }).click();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Add to the group" }).click();
  await expect(member(page, name)).toContainText("No account");
  await openMember(page, name);
}

async function proposeDinner(sql: Sql, groupId: string, proposedBy: string) {
  const [activity] = await sql<{ id: string }[]>`
    insert into activities (group_id, proposed_by, title, starts_at)
    select ${groupId}, id, 'Dinner', now() + interval '2 days'
    from members where group_id = ${groupId} and name = ${proposedBy} returning id`;
  return `/en/groups/${groupId}/activities/${activity!.id}`;
}

test("an Admin promotes, demotes and removes Members in the demo", async ({ page }) => {
  const url = await openDemo(page);
  await openMembers(page);
  await expect(member(page, "Grandma Rose")).toContainText("No account");
  await expect(member(page, "Léa")).toContainText("Admin");
  await expectAccessible(page);

  await openMember(page, "Karim");
  await expectAccessible(page);
  await page.getByRole("button", { name: "Make admin" }).click();
  await expect(page.getByText("Karim is now an admin.")).toBeFocused();
  await page.getByRole("button", { name: "Remove the admin role" }).click();
  await expect(page.getByText("Karim is no longer an admin.")).toBeFocused();

  const remove = page.getByRole("button", { name: "Remove from the group" });
  await remove.click();
  await expect(page.getByRole("button", { name: "No, keep them" })).toBeFocused();
  await expectAccessible(page);
  await page.getByRole("button", { name: "No, keep them" }).click();
  await expect(remove).toBeFocused();
  await remove.click();
  await page.getByRole("button", { name: "Yes, remove them" }).click();
  await expect(page).toHaveURL(new RegExp(`${groupIdOf(url)}/members$`));
  await expect(member(page, "Léa")).toBeVisible();
  await expect(member(page, "Karim")).toBeHidden();
});

test("the last Admin of a demo stays one, and View as still works", async ({ page }) => {
  await openDemo(page);
  await openMembers(page);
  await openMember(page, "Léa");
  await page.getByRole("button", { name: "Remove the admin role" }).click();
  await expect(page.getByText("Léa is no longer an admin.")).toBeVisible();
  // Nobody can be brought into a demo.
  await page.getByRole("link", { name: "Back to the members" }).click();
  await openMember(page, "Grandma Rose");
  await expect(page.getByRole("button", { name: "Remove from the group" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create a link" })).toBeHidden();

  await page.getByRole("link", { name: "Back to the members" }).click();
  await openMember(page, "You");
  await expect(page.getByText("A group always keeps at least one admin.")).toBeVisible();
  await expect(page.getByRole("button")).toHaveCount(0);

  await page.getByRole("link", { name: "Back to the members" }).click();
  await viewAs(page, "Member");
  await expect(member(page, "Léa").getByRole("link")).toBeHidden();
  await expect(page.getByRole("link", { name: "Add someone" })).toBeHidden();
  await expectAccessible(page);
  await viewAs(page, "Admin");
  await expect(member(page, "Léa").getByRole("link")).toBeVisible();
});

test("an Admin steps down after a confirmation, and no longer manages Members", async ({
  page,
}) => {
  const url = await openDemo(page);
  await openMembers(page);
  await openMember(page, "You");
  const memberUrl = page.url();
  await page.getByRole("button", { name: "Stop being an admin" }).click();
  await expect(page.getByText("Only another admin can give you the role back.")).toBeVisible();
  await page.getByRole("button", { name: "Yes, stop" }).click();
  await expect(page).toHaveURL(new RegExp(`${groupIdOf(url)}/members$`));
  await expect(member(page, "Léa").getByRole("link")).toBeHidden();
  await page.goto(memberUrl);
  await expect(page).toHaveURL(/\/members$/);
  expect((await page.goto(`${url}/members/new`))?.status()).toBe(404);
});

test("an Admin adds a Represented Member with only a name", async ({ page }) => {
  await openDemo(page);
  await openMembers(page);
  await page.getByRole("link", { name: "Add someone without an account" }).click();
  await page.getByRole("button", { name: "Add to the group" }).click();
  await expect(page.getByText("Enter their name.")).toBeVisible();
  await expect(page.getByLabel("Name", { exact: true })).toBeFocused();
  await expectAccessible(page);
  await page.getByLabel("Name", { exact: true }).fill("Paul");
  await page.getByRole("button", { name: "Add to the group" }).click();
  await expect(member(page, "Paul")).toContainText("No account");
  await page.getByRole("link", { name: "Back to the calendar" }).click();
  await page.getByRole("link", { name: "Lebanese dinner" }).first().click();
  await expect(answers(page, "No answer yet")).toContainText("Paul");
});

test("the person who opens the Takeover Link gets the place and its Votes, live for the Admin", async ({
  page,
  email,
  browser,
  baseURL,
  sql,
}) => {
  await signIn(page, email);
  const groupId = await createGroup(page, "Cousins");
  const activity = await proposeDinner(sql, groupId, "Ada");
  await addRepresented(page, "Rose");
  const memberUrl = page.url();
  await page.getByRole("button", { name: "Create a link" }).click();
  await expect(page.getByText("The link is ready.")).toBeFocused();
  await expectAccessible(page);
  const link = await page.getByLabel("Link for Rose").inputValue();
  await page.goto(activity);
  const vote = page.getByRole("group", { name: "Is Rose coming?" });
  await vote.getByRole("button", { name: "Yes" }).click();
  await expect(answers(page, "Coming")).toContainText("Rose");

  const guest = await newPerson(browser, baseURL);
  const guestEmail = `${crypto.randomUUID()}@example.com`;
  try {
    await guest.goto(link);
    await expect(guest.getByRole("heading", { level: 1 })).toHaveText("Join Cousins as Rose");
    await expectAccessible(guest);
    await guest.getByRole("link", { name: "Sign in to join" }).click();
    await signInHere(guest, guestEmail);
    await expect(guest).toHaveURL(link.replace("/takeovers", "/en/takeovers"));
    await expect(guest.getByText(`You are signed in as ${guestEmail}.`)).toBeVisible();
    await expectAccessible(guest);
    await guest.getByRole("button", { name: "I am Rose, join the group" }).click();
    await expect(guest).toHaveURL(new RegExp(`/en/groups/${groupId}$`));

    // The Admin's open page follows: the Vote is now Rose's own.
    await expect(vote).toBeHidden();
    await expect(answers(page, "Coming")).toContainText("Rose");
    await guest.goto(activity);
    const own = guest.getByRole("group", { name: "Are you coming?" });
    await expect(own.getByRole("button", { name: "Yes" })).toHaveAttribute("aria-pressed", "true");
    await own.getByRole("button", { name: "No", exact: true }).click();
    await expect(answers(page, "Not coming")).toContainText("Rose");

    await page.goto(memberUrl);
    await expect(page.getByRole("button", { name: "Make admin" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Create a link" })).toBeHidden();
    await guest.goto(link);
    await expect(guest.getByRole("heading", { level: 1 })).toHaveText("This link no longer works");
    await expectAccessible(guest);
  } finally {
    await guest.context().close();
    await sql`delete from groups where id = ${groupId}`;
    await deletePerson(sql, guestEmail);
  }
});

test("a Member cannot use a Takeover Link, which stays usable until it is replaced", async ({
  page,
  email,
}) => {
  await signIn(page, email);
  await createGroup(page, "Cousins");
  await addRepresented(page, "Rose");
  const memberUrl = page.url();
  await page.getByRole("button", { name: "Create a link" }).click();
  const link = await page.getByLabel("Link for Rose").inputValue();
  await page.goto(link);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("You are already in Cousins");
  await expectAccessible(page);

  await page.goto(memberUrl);
  await expect(page.getByLabel("Link for Rose")).toHaveValue(link);
  await page.getByRole("button", { name: "Revoke the link" }).click();
  await page.getByRole("button", { name: "Yes, revoke it" }).click();
  await expect(page.getByText("The link is revoked.")).toBeFocused();
  await page.getByRole("button", { name: "Create a link" }).click();
  await expect(page.getByLabel("Link for Rose")).not.toHaveValue(link);
  await page.goto(link);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This link no longer works");
});

test("a link used by someone else in the meantime is refused with an explanation", async ({
  page,
  email,
  sql,
}) => {
  const [group] = await sql<{ id: string }[]>`
    insert into groups (name, timezone) values ('Cousins', 'Europe/Paris') returning id`;
  const token = crypto.randomUUID();
  try {
    await sql`with place as (
      insert into members (group_id, name, is_represented)
      values (${group!.id}, 'Rose', true) returning id)
      insert into takeover_links (member_id, group_id, token, expires_at)
      select id, ${group!.id}, ${token}, now() + interval '1 hour' from place`;
    await signIn(page, email);
    await page.goto(`/fr/takeovers/${token}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Rejoindre Cousins en tant que Rose",
    );
    await sql`delete from takeover_links where token = ${token}`;
    await page.getByRole("button", { name: "Je suis Rose, rejoindre le groupe" }).click();
    await expect(page.getByText("Il a déjà servi, a expiré ou a été remplacé.")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ce lien ne fonctionne plus");
  } finally {
    await sql`delete from groups where id = ${group!.id}`;
  }
});

test("a removed Member loses their open page at once, and their Activity stays", async ({
  page,
  email,
  browser,
  baseURL,
  sql,
}) => {
  await signIn(page, email);
  const groupId = await createGroup(page, "Cousins");
  const guest = await newPerson(browser, baseURL);
  const guestEmail = `${crypto.randomUUID()}@example.com`;
  try {
    await guest.goto("/en/sign-in");
    await signInHere(guest, guestEmail);
    await expect(guest.getByText(`You are signed in as ${guestEmail}.`)).toBeVisible();
    await sql`insert into members (group_id, user_id, name)
      select ${groupId}, id, 'Grace' from users where email = ${guestEmail}`;
    const activity = await proposeDinner(sql, groupId, "Grace");
    const following = guest.waitForResponse("**/live");
    await guest.goto(activity);
    await following;
    await expect(answers(guest, "No answer yet")).toContainText("Grace");

    await openMembers(page);
    await openMember(page, "Grace");
    await page.getByRole("button", { name: "Make admin" }).click();
    await page.getByRole("button", { name: "Remove the admin role" }).click();
    await expect(page.getByText("Grace is no longer an admin.")).toContainText(
      "Links for people without an account no longer work",
    );
    await page.getByRole("button", { name: "Remove from the group" }).click();
    await page.getByRole("button", { name: "Yes, remove them" }).click();
    await expect(page).toHaveURL(/\/members$/);
    await expect(member(page, "Grace")).toBeHidden();
    await expect(guest.getByRole("heading", { level: 1 })).toHaveText("This page cannot be found");

    await page.goto(activity);
    await expect(page.getByText("Proposed by").locator("..")).toContainText("Grace");
    await expect(answers(page, "No answer yet")).toContainText("Ada");
    await expect(answers(page, "No answer yet")).not.toContainText("Grace");
  } finally {
    await guest.context().close();
    await sql`delete from groups where id = ${groupId}`;
    await deletePerson(sql, guestEmail);
  }
});

test("a Former Member is still shown among the voters of a past Activity", async ({ page }) => {
  const url = await openDemo(page);
  await page.goto(`${url}/members`);
  await openMember(page, "Karim");
  await page.getByRole("button", { name: "Remove from the group" }).click();
  await page.getByRole("button", { name: "Yes, remove them" }).click();
  await expect(page).toHaveURL(/\/members$/);
  const yesterday = addDays(dayOf(new Date(), "Europe/Paris"), -1);
  await page.goto(`${url}?date=${yesterday}`);
  await page.getByRole("link", { name: "Board game night" }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { name: "Maybe (1)" })).toBeVisible();
  await expect(answers(page, "Maybe")).toContainText("Karim");
  await expect(answers(page, "No answer yet")).toContainText("Grandma Rose");
  await expect(answers(page, "No answer yet")).not.toContainText("Karim");
  await expectAccessible(page);
});

test("a change that came too late is not announced as done", async ({ page, sql }) => {
  const url = await openDemo(page);
  // A page left open without updates still offers what is no longer possible.
  await page.route("**/live", (route) => route.abort());
  await page.goto(`${url}/members`);
  await openMember(page, "Karim");
  await sql`update members set left_at = now()
    where group_id = ${groupIdOf(url)} and name = 'Karim'`;
  await page.getByRole("button", { name: "Make admin" }).click();
  await expect(page).toHaveURL(/\/members$/);
  await expect(member(page, "Léa")).toBeVisible();
  await expect(member(page, "Karim")).toBeHidden();
  await expect(page.getByText("is now an admin")).toBeHidden();
});
