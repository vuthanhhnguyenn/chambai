import { handleJudgeQueued } from '@/lib/grading/judge-queued';

export const maxDuration = 60;

export async function GET(req: Request): Promise<Response> {
  return handleJudgeQueued(req.headers.get('authorization'));
}
