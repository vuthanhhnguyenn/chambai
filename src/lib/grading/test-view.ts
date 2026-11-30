import type { Verdict } from './verdict';

export const ACTUAL_OUTPUT_MAX = 2048;
export const COMPILE_OUTPUT_MAX = 4000;

export type TestView = {
  ord: number;
  isSample: boolean;
  verdict: Verdict;
  timeMs?: number;
  input?: string;
  expected?: string;
  actual?: string;
};

export function truncate(s: string, max: number): string {
  return s.length > max ? s.slice(0, max) : s;
}

/** actual_output is stored only for sample tests; hidden tests never keep output. */
export function storedActualOutput(isSample: boolean, stdout: string): string | null {
  return isSample ? truncate(stdout, ACTUAL_OUTPUT_MAX) : null;
}

export function toTestView(i: {
  ord: number;
  isSample: boolean;
  verdict: Verdict;
  timeMs: number | null | undefined;
  input?: string;
  expected?: string;
  actual?: string | null;
}): TestView {
  const v: TestView = { ord: i.ord, isSample: i.isSample, verdict: i.verdict };
  if (i.timeMs != null) v.timeMs = i.timeMs;
  if (i.isSample) {
    v.input = i.input ?? '';
    v.expected = i.expected ?? '';
    v.actual = i.actual ?? '';
  }
  return v;
}
