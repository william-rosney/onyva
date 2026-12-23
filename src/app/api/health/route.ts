import { getDb } from "@/server/db/client";
import { isDatabaseUp } from "@/server/db/health";

export const dynamic = "force-dynamic";

export async function GET() {
  const database = await isDatabaseUp(getDb());
  return Response.json({ database: database ? "up" : "down" }, { status: database ? 200 : 503 });
}
