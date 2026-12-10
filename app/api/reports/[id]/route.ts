import { api, json, readBody, requireActor } from "@/lib/server/api";
import { reportDetail, decideReport, decisionInput } from "@/lib/server/reports";
export function GET(request: Request, context: { params: Promise<{ id: string }> }) { return api(async () => json(await reportDetail(await requireActor(request), (await context.params).id))); }
export function PATCH(request: Request, context: { params: Promise<{ id: string }> }) { return api(async () => { const actor = await requireActor(request, ["admin", "moderator"]); await decideReport(actor, (await context.params).id, await readBody(request, decisionInput, 12000)); return json({ ok: true }); }); }
