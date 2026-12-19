import { requireSession } from "@/lib/auth/session";
import { canSessionReceiveEvent, subscribe, toClientLiveEvent } from "@/lib/events";
import { withErrors } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEARTBEAT_INTERVAL_MS = 25_000;

export const GET = withErrors(async (req: Request) => {
  const session = await requireSession(["OWNER", "STAFF", "INSTRUCTOR", "LEARNER"]);
  const encoder = new TextEncoder();

  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;

      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };

      const unsubscribe = subscribe((event) => {
        if (!canSessionReceiveEvent(event, session)) return;
        const payload = JSON.stringify(toClientLiveEvent(event));
        send(`data: ${payload}\n\n`);
      });

      const heartbeat = setInterval(() => {
        send(": heartbeat\n\n");
      }, HEARTBEAT_INTERVAL_MS);

      const handleAbort = () => {
        cleanup();
      };

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        req.signal.removeEventListener("abort", handleAbort);
        try {
          controller.close();
        } catch {
          // Stream may already be closed when the client disconnects.
        }
      };

      req.signal.addEventListener("abort", handleAbort);
      send(": connected\n\n");
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
});
