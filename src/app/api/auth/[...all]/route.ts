import { getAuth } from "@/server/auth/auth";

const handler = (request: Request) => getAuth().handler(request);

export { handler as GET, handler as POST };
