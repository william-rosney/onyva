import { expect, type Browser, type Page } from "@playwright/test";
import type { Sql } from "postgres";
import { arriveAsVisitor, groupIdOf } from "./open-demo";
import { askForCode, readCode } from "./sign-in";

export async function createGroup(page: Page, name: string) {
  await page.goto("/en/groups/new");
  await page.getByLabel("Name of the group").fill(name);
  await page.getByLabel("Your name").fill("Ada");
  await page.getByRole("button", { name: "Create the group" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  return groupIdOf(page.url());
}

/** Someone else, on their own device. */
export async function newPerson(browser: Browser, baseURL?: string) {
  const context = await browser.newContext({ baseURL, locale: "en-GB" });
  const page = await context.newPage();
  await arriveAsVisitor(page);
  return page;
}

/** Continues from the sign-in page, wherever the person came from. */
export async function signInHere(page: Page, email: string) {
  await askForCode(page, email);
  await page.getByLabel("Six-digit code").fill(await readCode(email));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

/** Deletes the account of someone who joined the Group of a test, and their place in it. */
export async function deletePerson(sql: Sql, email: string) {
  await sql`delete from activities where proposed_by in (
    select members.id from members join users on users.id = user_id where email = ${email})`;
  await sql`delete from members where user_id in (select id from users where email = ${email})`;
  await sql`delete from users where email = ${email}`;
}
