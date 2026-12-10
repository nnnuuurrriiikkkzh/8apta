import { api, json, requireActor } from "@/lib/server/api";
import { accessEvents } from "@/lib/server/admin-users";

export function GET(request: Request) {
  return api(async () => { await requireActor(request, ["admin"]); return json(await accessEvents(request.url)); });
}
