import { QuotaExceededError } from './errors';
import type { Judge, Language, RunRequest, RunResult } from './types';

export interface Judge0Config {
  baseUrl: string;
  apiKey: string;
  apiHost: string;
  langIds: Record<Language, number>;
  fetchFn?: typeof fetch;
}

const enc = (s: string) => Buffer.from(s, 'utf8').toString('base64');
const dec = (s: string | null | undefined) =>
  s ? Buffer.from(s, 'base64').toString('utf8') : '';

function mapStatus(id: number | undefined): RunResult['status'] {
  switch (id) {
    case 3:
    case 4:
      return 'ok';
    case 5:
      return 'time_limit';
    case 6:
      return 'compile_error';
    case 7:
    case 8:
    case 9:
    case 10:
    case 11:
    case 12:
      return 'runtime_error';
    default:
      return 'system_error';
  }
}

const systemError = (msg: string): RunResult => ({
  status: 'system_error',
  stdout: '',
  stderr: msg,
});

interface Judge0Response {
  status?: { id?: number };
  stdout?: string | null;
  stderr?: string | null;
  compile_output?: string | null;
  message?: string | null;
  time?: string | number | null;
  memory?: number | null;
}

export class Judge0RapidApiJudge implements Judge {
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly cfg: Judge0Config) {
    this.baseUrl = cfg.baseUrl.replace(/\/+$/, '');
    this.fetchFn = cfg.fetchFn ?? fetch;
  }

  async run(req: RunRequest): Promise<RunResult> {
    let res: Response;
    try {
      res = await this.fetchFn(
        `${this.baseUrl}/submissions?base64_encoded=true&wait=true`,
        {
          method: 'POST',
          headers: {
            'X-RapidAPI-Key': this.cfg.apiKey,
            'X-RapidAPI-Host': this.cfg.apiHost,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            language_id: this.cfg.langIds[req.language],
            source_code: enc(req.source),
            stdin: enc(req.stdin),
            cpu_time_limit: req.timeLimitMs / 1000,
            wall_time_limit: (req.timeLimitMs * 3) / 1000,
            memory_limit: req.memoryLimitKb,
          }),
          signal: AbortSignal.timeout(20000),
        },
      );
    } catch (e) {
      const timedOut = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
      return systemError(timedOut ? 'Judge0 request timed out' : 'Judge0 network error');
    }

    if (res.status === 429) throw new QuotaExceededError();
    if (!res.ok) return systemError(`Judge0 HTTP ${res.status}`);

    let data: Judge0Response;
    try {
      data = (await res.json()) as Judge0Response;
    } catch {
      return systemError('Judge0 returned invalid JSON');
    }

    const result: RunResult = {
      status: mapStatus(data.status?.id),
      stdout: dec(data.stdout),
      stderr: dec(data.stderr) || dec(data.message) || undefined,
    };
    const compileOutput = dec(data.compile_output);
    if (compileOutput) result.compileOutput = compileOutput;
    if (data.time != null && data.time !== '') {
      const t = Number(data.time);
      if (Number.isFinite(t)) result.timeMs = Math.round(t * 1000);
    }
    if (typeof data.memory === 'number') result.memoryKb = data.memory;
    return result;
  }
}
