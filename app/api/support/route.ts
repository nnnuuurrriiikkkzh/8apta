import { api, json, readBody, requireActor } from "@/lib/server/api";
import { createTicket, listTickets, ticketInput } from "@/lib/server/support";
export function GET(request: Request) { return api(async () => json(await listTickets(await requireActor(request), request.url))); }
export function POST(request: Request) { return api(async () => { const actor = await requireActor(request); return json(await createTicket(actor, await readBody(request, ticketInput, 20000)), 201); }); }
