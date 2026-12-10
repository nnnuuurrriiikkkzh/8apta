import { api, json } from "@/lib/server/api";
import { getCurrentSession } from "@/lib/server/session";
import { catalogFor } from "@/lib/server/catalog";
export async function GET(request: Request) { return api(async () => json(await catalogFor((await getCurrentSession(request.headers))?.user || null))); }
