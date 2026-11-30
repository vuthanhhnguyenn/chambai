import { describe, expect, it } from 'vitest';
import { checkSource, SUBMIT_ERROR_MESSAGES } from './messages';

describe('checkSource', () => {
  it('accepts normal code', () => expect(checkSource('int main(){}')).toBeNull());
  it('rejects empty and whitespace-only', () => {
    expect(checkSource('')).toBe('empty');
    expect(checkSource('  \n\t ')).toBe('empty');
  });
  it('rejects more than 64 KB (bytes, not chars)', () => {
    expect(checkSource('a'.repeat(65536))).toBeNull();
    expect(checkSource('a'.repeat(65537))).toBe('too_large');
    expect(checkSource('é'.repeat(40000))).toBe('too_large');
    expect(checkSource(' '.repeat(70 * 1024))).toBe('too_large');
  });
  it('has verbatim copy', () => {
    expect(SUBMIT_ERROR_MESSAGES.too_large).toBe('Code dài quá rồi (tối đa 64 KB).');
    expect(SUBMIT_ERROR_MESSAGES.not_assigned).toBe('Bài này chưa được giao cho em.');
  });
});
