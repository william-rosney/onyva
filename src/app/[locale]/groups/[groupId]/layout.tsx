import { loadGroup } from "./load";

/**
 * Refuses non-Members before anything is sent. Below this point the loading screen may already
 * have been streamed with a 200 status, too late for a 404.
 */
export default async function GroupLayout({
  children,
  params,
}: LayoutProps<"/[locale]/groups/[groupId]">) {
  await loadGroup((await params).groupId);
  return children;
}
