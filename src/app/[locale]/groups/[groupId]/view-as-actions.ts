"use server";

import { refresh } from "next/cache";
import { viewAs, type Membership } from "@/server/access";
import { getDb } from "@/server/db/client";
import { getUserId, orNotFound } from "./load";

/** Changes the visitor's role in their Demo Group, then shows the page as that role sees it. */
export async function switchRole(
  groupId: string,
  role: Membership["member"]["role"],
): Promise<void> {
  await orNotFound(viewAs(getDb(), await getUserId(), groupId, role));
  refresh();
}
