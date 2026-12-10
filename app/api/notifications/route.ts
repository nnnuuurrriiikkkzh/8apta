import { api, json, readBody, requireActor } from "@/lib/server/api";
import { notificationsFor, notificationReadInput, readNotifications } from "@/lib/server/notifications";
export function GET(request: Request) { return api(async () => json(await notificationsFor(await requireActor(request), request.url))); }
export function PATCH(request: Request) { return api(async () => { const actor = await requireActor(request); await readNotifications(actor, await readBody(request, notificationReadInput)); return json({ ok: true }); }); }
