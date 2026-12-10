import { api, json, readBody, requireActor } from "@/lib/server/api";
import { replyTicket, ticketReplyInput } from "@/lib/server/support";
export function POST(request: Request, context: { params: Promise<{ id: string }> }) { return api(async () => { const actor = await requireActor(request); return json(await replyTicket(actor, (await context.params).id, await readBody(request, ticketReplyInput, 20000)), 201); }); }
