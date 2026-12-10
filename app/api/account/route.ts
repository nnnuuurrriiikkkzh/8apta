import { getCurrentSession } from "@/lib/server/session";

export async function GET(request: Request) {
  const session = await getCurrentSession(request.headers);
  if (!session) return Response.json({ error: "Войдите в аккаунт." }, { status: 401, headers: { "Cache-Control": "private, no-store" } });
  const { id, name, email, emailVerified, role } = session.user;
  return Response.json({ user: { id, name, email, emailVerified, role } }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
