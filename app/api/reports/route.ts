import { api, json, readBody, requireActor } from "@/lib/server/api";
import { createReport, listReports, reportInput } from "@/lib/server/reports";
export function GET(request: Request) { return api(async () => json(await listReports(await requireActor(request), request.url))); }
export function POST(request: Request) { return api(async () => { const actor = await requireActor(request); return json(await createReport(actor, await readBody(request, reportInput, 12000)), 201); }); }
