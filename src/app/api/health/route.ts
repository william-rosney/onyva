import { getDb } from "@/server/db/client";
import { isDatabaseUp } from "@/server/db/health";

export const dynamic = "force-dynamic";

export async function GET() {
  const database = await isDatabaseUp(getDb());
  return Response.json(
    // The version tells a deployment whether it is the one answering.
    { database: database ? "up" : "down", version: process.env.APP_VERSION || null },
    { status: database ? 200 : 503 },
  );
}
