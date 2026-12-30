import { expect, type Page } from "@playwright/test";
import type { Sql } from "postgres";
import { expectAccessible } from "./accessible";
import { followGroupLink } from "./group-menu";
import { openDemo, viewAs } from "./open-demo";
import { createGroup, deletePerson, newPerson, signInHere } from "./people";
import { signIn, test } from "./sign-in";

test.use({ timezoneId: "Europe/Paris" });
// People really sign in here, with the captcha and an email, and some tests open a second browser.
test.describe.configure({ timeout: 60_000 });

const leave = (page: Page) => page.getByRole("button", { name: "Leave the group" });
const deleteGroup = (page: Page) => page.getByRole("button", { name: "Delete the group" });
const heading = (page: Page) => page.getByRole("heading", { level: 1 });

/** Brings someone who has an account into a Group as Grace, with an Activity of theirs to come. */
async function addGrace(sql: Sql, groupId: string, email: string) {
  await sql`insert into members (group_id, user_id, name)
    select ${groupId}, id, 'Grace' from users where email = ${email}`;
  const [activity] = await sql<{ id: string }[]>`
    insert into activities (group_id, proposed_by, title, starts_at)
    select ${groupId}, id, 'Dinner', now() + interval '2 days'
    from members where group_id = ${groupId} and name = 'Grace' returning id`;
  return `/en/groups/${groupId}/activities/${activity!.id}`;
}

test("a Member leaves, then deletes their account, and their Activity stays without their name", async ({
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
    const activity = await addGrace(sql, groupId, guestEmail);
    const author = page.getByText("Proposed by").locator("..");
    const coming = page.getByRole("region", { name: /^Coming \(/ });

    await guest.goto(activity);
    await guest.getByRole("button", { name: "Yes", exact: true }).click();
    await page.goto(activity);
    await expect(coming).toContainText("Grace");

    await guest.goto(`/en/groups/${groupId}/members`);
    await expect(deleteGroup(guest)).toBeHidden();
    await leave(guest).click();
    await expect(guest.getByRole("button", { name: "No, stay" })).toBeFocused();
    await expectAccessible(guest);
    await guest.getByRole("button", { name: "No, stay" }).click();
    await expect(leave(guest)).toBeFocused();
    await leave(guest).click();
    await guest.getByRole("button", { name: "Yes, leave" }).click();
    await expect(guest).toHaveURL(/\/en$/);
    await expect(guest.getByText("You are not in a group yet.")).toBeVisible();
    // The page the Admin has open follows.
    await expect(coming).not.toContainText("Grace");
    await expect(author).toContainText("Grace");

    await expectAccessible(guest);
    await guest.getByRole("link", { name: "Delete my account" }).click();
    await expect(heading(guest)).toHaveText("Delete my account");
    await expectAccessible(guest);
    await guest.getByRole("button", { name: "Delete my account" }).click();
    await expectAccessible(guest);
    await guest.getByRole("button", { name: "Yes, delete it" }).click();
    await expect(guest).toHaveURL(/\/en$/);
    await expect(guest.getByRole("button", { name: "Try the demo" })).toBeVisible();
    await expect(author).toContainText("Former member");
    await expect(page.getByText("Grace")).toHaveCount(0);
    await page.goto(activity.replace("/en/", "/fr/"));
    await expect(page.getByText("Ancien membre")).toBeVisible();
    await expectAccessible(page);
    await guest.goto("/en/delete-account");
    await expect(guest).toHaveURL(/\/en\/sign-in$/);
  } finally {
    await guest.context().close();
    await sql`delete from groups where id = ${groupId}`;
    await deletePerson(sql, guestEmail);
  }
});

test("a past Vote of a deleted account is shown as a Former member's", async ({ page, sql }) => {
  const url = await openDemo(page);
  const groupId = url.split("/").at(-1)!;
  await sql`update members set name = null, left_at = now()
    where group_id = ${groupId} and name = 'Karim'`;
  const [past] = await sql<{ id: string }[]>`select activities.id from activities
    join votes on activity_id = activities.id join members on members.id = member_id
    where activities.group_id = ${groupId} and members.name is null and starts_at < now() limit 1`;
  await page.goto(`${url}/activities/${past!.id}`);
  await expect(page.getByRole("listitem").filter({ hasText: "Former member" })).toBeVisible();
  await expectAccessible(page);
});

test("the last Admin cannot leave, and deletes the Group before their account", async ({
  page,
  email,
}) => {
  await signIn(page, email);
  const groupId = await createGroup(page, "Cousins");
  await page.goto("/en/delete-account");
  await expect(page.getByRole("heading", { name: "One thing to do first" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeHidden();
  await expectAccessible(page);

  await page.getByRole("link", { name: "Cousins" }).click();
  await expect(heading(page)).toHaveText("Members");
  await expect(page.getByText("You are the last admin.")).toBeVisible();
  await expect(leave(page)).toBeHidden();
  await deleteGroup(page).click();
  await expect(page.getByRole("heading", { name: "Delete Cousins?" })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "No, keep it" }).click();
  await expect(deleteGroup(page)).toBeFocused();
  await deleteGroup(page).click();
  await page.getByRole("button", { name: "Yes, delete it" }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByText("You are not in a group yet.")).toBeVisible();
  expect((await page.goto(`/en/groups/${groupId}`))?.status()).toBe(404);

  await page.goto("/en/delete-account");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByRole("button", { name: "Yes, delete it" }).click();
  await expect(page.getByRole("button", { name: "Try the demo" })).toBeVisible();
});

test("someone who became the last Admin meanwhile is told why they stay", async ({
  page,
  email,
  sql,
}) => {
  await signIn(page, email);
  const groupId = await createGroup(page, "Cousins");
  // A page left open without updates still offers what is no longer possible.
  await page.route("**/live", (route) => route.abort());
  const [second] = await sql<{ id: string }[]>`insert into users (name, email)
    values ('Grace', ${`${crypto.randomUUID()}@example.com`}) returning id`;
  try {
    await sql`insert into members (group_id, user_id, name, role)
      values (${groupId}, ${second!.id}, 'Grace', 'admin')`;
    const setRole = (role: string) =>
      sql`update members set role = ${role}::member_role where user_id = ${second!.id}`;
    await page.goto(`/en/groups/${groupId}/members`);
    await leave(page).click();
    await setRole("member");
    await page.getByRole("button", { name: "Yes, leave" }).click();
    await expect(page.getByRole("status")).toContainText("You are the last admin.");
    await expect(leave(page)).toBeHidden();

    await setRole("admin");
    await page.goto("/en/delete-account");
    await page.getByRole("button", { name: "Delete my account" }).click();
    await setRole("member");
    await page.getByRole("button", { name: "Yes, delete it" }).click();
    await expect(page.getByText("Your account was not deleted")).toBeFocused();
    await expect(page.getByRole("link", { name: "Cousins" })).toBeVisible();
  } finally {
    await sql`delete from members where user_id = ${second!.id}`;
    await sql`delete from users where id = ${second!.id}`;
  }
});

test("the visitor of a demo leaves it as a Member, then deletes another as an Admin", async ({
  page,
}) => {
  const first = await openDemo(page);
  await page.goto(`${first}/members`);
  await viewAs(page, "Member");
  await expect(deleteGroup(page)).toBeHidden();
  await leave(page).click();
  await expect(page.getByText("Your demo is deleted at once.")).toBeVisible();
  await page.getByRole("button", { name: "Yes, leave" }).click();
  await expect(page).toHaveURL(/\/en$/);

  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(heading(page)).toHaveText("Sunday friends");
  expect(page.url()).not.toBe(first);
  await followGroupLink(page, "Members");
  await deleteGroup(page).click();
  await page.getByRole("button", { name: "Yes, delete it" }).click();
  await expect(page).toHaveURL(/\/en$/);
});
