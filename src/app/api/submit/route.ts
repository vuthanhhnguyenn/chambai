import { getCurrentProfile } from '@/lib/auth';
import { handleSubmit } from '@/lib/submissions/handlers';

export const maxDuration = 60;

export async function POST(req: Request): Promise<Response> {
  const profile = await getCurrentProfile();
  if (!profile) return Response.json({ error: 'Chưa đăng nhập' }, { status: 401 });
  const body: unknown = await req.json().catch(() => null);
  return handleSubmit(profile, body);
}
