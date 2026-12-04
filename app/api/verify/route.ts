import { verifyInvoice } from "@/lib/pipeline";
import type { StreamEvent } from "@/lib/types";

export const maxDuration = 300;

// The extractor reads a PDF or one of these image types. Anything else is
// turned away here, before a run starts, with a message saying what to send.
const FILE_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp", "image/gif"];

// Streams the agents' steps as they happen (one JSON object per line),
// then the finished evidence packet.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { text?: string; file?: { mediaType: string; data: string; name?: string }; call?: boolean } | null;
  if (!body || (!body.text?.trim() && !body.file?.data)) {
    return Response.json({ error: "Send invoice text or a file." }, { status: 400 });
  }
  if (body.file?.data && !FILE_TYPES.includes(body.file.mediaType)) {
    return Response.json({ error: "Send the invoice as a PDF, PNG, JPEG, WebP or GIF, or paste its text." }, { status: 415 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: StreamEvent) => controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      try {
        const packet = await verifyInvoice({ text: body.text?.trim() || undefined, file: body.file }, (step) => send({ type: "step", step }), send, { call: body.call === true });
        send({ type: "packet", packet });
      } catch (e) {
        send({ type: "error", message: e instanceof Error ? e.message : String(e) });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
