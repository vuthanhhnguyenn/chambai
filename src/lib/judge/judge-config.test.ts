import { describe, expect, it } from 'vitest';
import { readJudge0Config } from './judge-config';

describe('readJudge0Config', () => {
  it('applies defaults when only the API key is set', () => {
    expect(readJudge0Config({ JUDGE0_API_KEY: 'k' })).toEqual({
      baseUrl: 'https://judge0-ce.p.rapidapi.com',
      apiKey: 'k',
      apiHost: 'judge0-ce.p.rapidapi.com',
      langIds: { cpp: 54, python: 71 },
    });
  });
  it('respects overrides', () => {
    expect(
      readJudge0Config({
        JUDGE0_API_KEY: 'k',
        JUDGE0_BASE_URL: 'https://x.test',
        JUDGE0_API_HOST: 'x.test',
        JUDGE0_LANG_CPP: '52',
        JUDGE0_LANG_PYTHON: '100',
      }),
    ).toEqual({
      baseUrl: 'https://x.test',
      apiKey: 'k',
      apiHost: 'x.test',
      langIds: { cpp: 52, python: 100 },
    });
  });
  it('throws naming JUDGE0_API_KEY when missing or empty', () => {
    expect(() => readJudge0Config({})).toThrow(/JUDGE0_API_KEY/);
    expect(() => readJudge0Config({ JUDGE0_API_KEY: '' })).toThrow(/JUDGE0_API_KEY/);
  });
  it('treats empty base URL / host as unset', () => {
    const c = readJudge0Config({ JUDGE0_API_KEY: 'k', JUDGE0_BASE_URL: '', JUDGE0_API_HOST: '' });
    expect(c.baseUrl).toBe('https://judge0-ce.p.rapidapi.com');
    expect(c.apiHost).toBe('judge0-ce.p.rapidapi.com');
  });
});
