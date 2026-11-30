import { describe, expect, it, vi } from 'vitest';
import { Judge0RapidApiJudge } from './judge0';
import { QuotaExceededError } from './errors';
import type { RunRequest } from './types';

const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64');
const req: RunRequest = {
  language: 'cpp',
  source: 'int main(){}',
  stdin: '1 2',
  timeLimitMs: 1000,
  memoryLimitKb: 262144,
};

function make(fetchFn: typeof fetch, baseUrl = 'https://j0.example/') {
  return new Judge0RapidApiJudge({
    baseUrl,
    apiKey: 'secret-key',
    apiHost: 'j0.example',
    langIds: { cpp: 54, python: 71 },
    fetchFn,
  });
}
const jsonRes = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('Judge0RapidApiJudge', () => {
  it('sends base64 source/stdin with limits and auth headers', async () => {
    const fetchFn = vi.fn(() => jsonRes({ status: { id: 3 } }));
    await make(fetchFn as unknown as typeof fetch).run(req);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://j0.example/submissions?base64_encoded=true&wait=true');
    const h = init.headers as Record<string, string>;
    expect(h['X-RapidAPI-Key']).toBe('secret-key');
    expect(h['X-RapidAPI-Host']).toBe('j0.example');
    expect(h['Content-Type']).toBe('application/json');
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({
      language_id: 54,
      source_code: b64('int main(){}'),
      stdin: b64('1 2'),
      cpu_time_limit: 1,
      wall_time_limit: 3,
      memory_limit: 262144,
    });
    expect(init.method).toBe('POST');
  });

  it.each([
    [1, 'system_error'], [2, 'system_error'],
    [3, 'ok'], [4, 'ok'], [5, 'time_limit'], [6, 'compile_error'],
    [7, 'runtime_error'], [8, 'runtime_error'], [9, 'runtime_error'],
    [10, 'runtime_error'], [11, 'runtime_error'], [12, 'runtime_error'],
    [13, 'system_error'], [14, 'system_error'], [99, 'system_error'],
  ])('maps Judge0 status %i -> %s', async (id, expected) => {
    const fetchFn = vi.fn(() => jsonRes({ status: { id } }));
    const r = await make(fetchFn as unknown as typeof fetch).run(req);
    expect(r.status).toBe(expected);
  });

  it('decodes UTF-8 stdout/stderr/compile_output from base64', async () => {
    const fetchFn = vi.fn(() =>
      jsonRes({
        status: { id: 6 },
        stdout: b64('Xin chào\n'),
        stderr: b64('lỗi'),
        compile_output: b64('error: thiếu ;'),
      }),
    );
    const r = await make(fetchFn as unknown as typeof fetch).run(req);
    expect(r.stdout).toBe('Xin chào\n');
    expect(r.stderr).toBe('lỗi');
    expect(r.compileOutput).toBe('error: thiếu ;');
  });

  it('treats null outputs as empty and omits compileOutput', async () => {
    const fetchFn = vi.fn(() =>
      jsonRes({ status: { id: 3 }, stdout: null, stderr: null, compile_output: null }),
    );
    const r = await make(fetchFn as unknown as typeof fetch).run(req);
    expect(r.stdout).toBe('');
    expect(r.compileOutput).toBeUndefined();
  });

  it('parses time "0.012" -> 12 ms and memory', async () => {
    const fetchFn = vi.fn(() => jsonRes({ status: { id: 3 }, time: '0.012', memory: 3456 }));
    const r = await make(fetchFn as unknown as typeof fetch).run(req);
    expect(r.timeMs).toBe(12);
    expect(r.memoryKb).toBe(3456);
  });

  it('throws QuotaExceededError on HTTP 429', async () => {
    const fetchFn = vi.fn(() => jsonRes({ message: 'limit' }, 429));
    await expect(make(fetchFn as unknown as typeof fetch).run(req)).rejects.toBeInstanceOf(
      QuotaExceededError,
    );
  });

  it('returns system_error on HTTP 5xx', async () => {
    const fetchFn = vi.fn(() => jsonRes({}, 503));
    const r = await make(fetchFn as unknown as typeof fetch).run(req);
    expect(r.status).toBe('system_error');
    expect(r.stdout).toBe('');
    expect(r.stderr).toContain('503');
  });

  it('returns system_error on network error without leaking the key', async () => {
    const fetchFn = vi.fn(() => Promise.reject(new Error('boom secret-key')));
    const r = await make(fetchFn as unknown as typeof fetch).run(req);
    expect(r.status).toBe('system_error');
    expect(r.stderr).not.toContain('secret-key');
  });

  it('returns system_error on invalid JSON', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(new Response('<html>', { status: 200 })));
    const r = await make(fetchFn as unknown as typeof fetch).run(req);
    expect(r.status).toBe('system_error');
  });
});
