import { api, json, requireActor } from "@/lib/server/api";
import { conversations } from "@/lib/server/messages";
export function GET(request: Request) { return api(async () => json(await conversations(await requireActor(request), request.url))); }
