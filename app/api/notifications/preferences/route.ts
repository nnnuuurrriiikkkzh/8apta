import { api, json, readBody, requireActor } from "@/lib/server/api";
import { preferenceInput, savePreferences } from "@/lib/server/notifications";
export function PATCH(request: Request) { return api(async () => { const actor = await requireActor(request); await savePreferences(actor, await readBody(request, preferenceInput)); return json({ ok: true }); }); }
