import { AccessDenied, followGroup } from "@/server/access";
import { getSession } from "@/server/auth/session";
import { getDb } from "@/server/db/client";

/** The browser takes a longer silence for a lost connection. See `live-updates.tsx`. */
const PING_EVERY = 20_000;

/** How to end each open stream. */
const openStreams = new Set<() => void>();
let isStopping = false;

/** Next.js waits for every response to end before it stops, and these never do by themselves. */
function endAllStreams() {
  isStopping = true;
  for (const end of openStreams) end();
}

/** Streams "change" each time the Group should be read again. It never carries Group data. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/groups/[groupId]/live">,
) {
  if (!process.listeners("SIGTERM").includes(endAllStreams)) process.on("SIGTERM", endAllStreams);
  if (isStopping) return new Response(null, { status: 503, headers: { Connection: "close" } });
  const session = await getSession();
  if (!session) return new Response(null, { status: 404 });

  const encoder = new TextEncoder();
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  let unfollow: (() => void) | undefined;
  let pings: ReturnType<typeof setInterval> | undefined;
  let isOver = false;
  function stop() {
    isOver = true;
    clearInterval(pings);
    unfollow?.();
    openStreams.delete(end);
  }
  function end() {
    if (isOver) return;
    stop();
    controller.close();
  }
  const stream = new ReadableStream<Uint8Array>({
    start: (created) => void (controller = created),
    cancel: stop,
  });
  const send = (event: "change" | "ping") =>
    controller.enqueue(encoder.encode(`event: ${event}\ndata:\n\n`));

  try {
    unfollow = await followGroup(getDb(), session.user.id, (await params).groupId, {
      onChange: () => send("change"),
      // The page reads the Group again one last time, and finds that it is out of reach.
      onRefused: () => {
        if (isOver) return;
        send("change");
        end();
      },
      onFailed: end,
    });
    // The visitor may have left, or been refused, while this was starting.
    if (isOver) unfollow();
    else if (isStopping) end();
    else {
      pings = setInterval(() => send("ping"), PING_EVERY);
      openStreams.add(end);
    }
  } catch (error) {
    if (error instanceof AccessDenied) return new Response(null, { status: 404 });
    throw error;
  }

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      // "no-transform" keeps compression from holding events back.
      "Cache-Control": "no-cache, no-transform",
      // Otherwise the browser reconnects through the same connection, which delays a stop.
      Connection: "close",
    },
  });
}
