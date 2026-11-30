export type Language = 'cpp' | 'python';

export interface RunRequest {
  language: Language;
  source: string;
  stdin: string;
  timeLimitMs: number;
  memoryLimitKb: number;
}

export interface RunResult {
  status: 'ok' | 'compile_error' | 'runtime_error' | 'time_limit' | 'system_error';
  stdout: string;
  stderr?: string;
  compileOutput?: string;
  timeMs?: number;
  memoryKb?: number;
}

export interface Judge {
  run(req: RunRequest): Promise<RunResult>; // 1 lần gọi = 1 lượt quota
}
