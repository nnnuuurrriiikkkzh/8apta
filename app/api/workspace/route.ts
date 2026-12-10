import { api, json, requireActor } from "@/lib/server/api";
import { recruitingFor } from "@/lib/server/recruiting";
export async function GET(request: Request) { return api(async () => json(await recruitingFor(await requireActor(request)))); }
