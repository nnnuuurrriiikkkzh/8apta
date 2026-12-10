import { api, json, requireActor } from "@/lib/server/api";
import { messagesFor } from "@/lib/server/messages";
export function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return api(async () => json(await messagesFor(await requireActor(request), (await context.params).id, request.url)));
}
