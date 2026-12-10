import { api, json, readBody, requireActor } from "@/lib/server/api";
import { readConversation, readInput } from "@/lib/server/messages";
export function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return api(async () => { const actor = await requireActor(request); const input = await readBody(request, readInput); await readConversation(actor, (await context.params).id, input.through); return json({ ok: true }); });
}
