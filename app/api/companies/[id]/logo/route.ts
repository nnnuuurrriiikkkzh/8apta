import { api } from "@/lib/server/api";
import { getCurrentSession } from "@/lib/server/session";
import { companyLogo } from "@/lib/server/catalog";
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) { return api(async () => companyLogo((await context.params).id, (await getCurrentSession(request.headers))?.user || null)); }
