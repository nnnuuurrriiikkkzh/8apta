import { api, json, readBody, requireActor } from "@/lib/server/api";
import { joinTeam } from "@/lib/server/team";
import { teamJoinSchema } from "@/lib/team-validation";
export async function POST(request: Request) { return api(async () => {
 const result = await joinTeam(await requireActor(request, ["seeker", "employer"]), await readBody(request, teamJoinSchema));
 return json({ id: result.id }, 201);
}); }
