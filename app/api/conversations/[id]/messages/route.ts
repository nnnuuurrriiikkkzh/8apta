import { api, json, readBody, requireActor } from "@/lib/server/api";
import { messageInput, sendMessage } from "@/lib/server/messages";
export function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return api(async () => { const actor = await requireActor(request); const input = await readBody(request, messageInput, 16000); return json(await sendMessage(actor, (await context.params).id, input), 201); });
}
