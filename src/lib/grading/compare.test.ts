import { describe, expect, it } from 'vitest';
import { outputsMatch } from './compare';

describe('outputsMatch', () => {
  it('ignores a trailing newline', () => {
    expect(outputsMatch('3\n', '3')).toBe(true);
  });
  it('ignores CRLF, trailing spaces and trailing blank lines', () => {
    expect(outputsMatch('1 2\r\n3\r\n', '1 2   \n3\n\n\n')).toBe(true);
  });
  it('keeps inner whitespace significant', () => {
    expect(outputsMatch('1 2', '1  2')).toBe(false);
  });
  it('handles unicode text', () => {
    expect(outputsMatch('Xin chào', 'Xin chào\n')).toBe(true);
  });
  it('counts leading blank lines', () => {
    expect(outputsMatch('\n1', '1')).toBe(false);
  });
  it('treats two empty strings as equal', () => {
    expect(outputsMatch('', '')).toBe(true);
  });
});
