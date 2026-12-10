import { api, requireActor } from "@/lib/server/api";
import { profileAvatar } from "@/lib/server/recruiting";
export async function GET(request: Request) { return api(async () => profileAvatar(await requireActor(request, ["seeker"]))); }
