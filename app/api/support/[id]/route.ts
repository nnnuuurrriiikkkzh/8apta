import { api, json, readBody, requireActor } from "@/lib/server/api";
import { ticketDetail, changeTicketStatus, ticketStatusInput } from "@/lib/server/support";
export function GET(request: Request, context: { params: Promise<{ id: string }> }) { return api(async () => json(await ticketDetail(await requireActor(request), (await context.params).id, request.url))); }
export function PATCH(request: Request, context: { params: Promise<{ id: string }> }) { return api(async () => { const actor = await requireActor(request); await changeTicketStatus(actor, (await context.params).id, await readBody(request, ticketStatusInput)); return json({ ok: true }); }); }
