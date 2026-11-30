import { describe, expect, it } from 'vitest';
import { ENCOURAGEMENTS, pickEncouragement } from './encouragements';
import type { OutcomeKey } from '@/lib/grading/outcome';

const KEYS: OutcomeKey[] = ['all_passed', 'partial', 'none_passed', 'compile_error', 'time_limit', 'many_attempts'];

describe('pickEncouragement', () => {
  it('fills passed/total', () => {
    expect(pickEncouragement('partial', { passed: 2, total: 3, attempt: 1, late: false }, () => 0)).toBe(
      'Qua 2/3 test rồi, còn chút xíu nữa thôi.',
    );
  });
  it('fills attempt number', () => {
    expect(pickEncouragement('many_attempts', { passed: 1, total: 3, attempt: 4, late: false }, () => 0)).toBe(
      'Lần thứ 4 rồi, kiên trì ghê! Bí quá thì cứ để đấy, buổi sau mình cùng xem.',
    );
  });
  it('appends the late sentence', () => {
    expect(pickEncouragement('all_passed', { passed: 3, total: 3, attempt: 1, late: true }, () => 0)).toBe(
      'Chuẩn luôn! Qua hết test rồi. Hơi muộn chút, nhưng vẫn làm là tốt rồi!',
    );
  });
  it('every list is non-empty and never leaves a placeholder', () => {
    for (const key of KEYS) {
      expect(ENCOURAGEMENTS[key].length).toBeGreaterThan(0);
      for (let i = 0; i < ENCOURAGEMENTS[key].length; i++) {
        const rand = () => i / ENCOURAGEMENTS[key].length;
        const s = pickEncouragement(key, { passed: 1, total: 3, attempt: 3, late: true }, rand);
        expect(s).not.toContain('{');
      }
    }
  });
});
