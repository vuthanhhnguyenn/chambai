import { describe, expect, it } from 'vitest';
import { parseProblemsMarkdown } from './import-problems';

const DEF = { languages: ['cpp' as const], testVisibility: 'sample' as const };
const ONE = [
  '# Bộ đề',
  '1. **Tiêu đề**: hướng dẫn',
  '## Bài 1. Tổng',
  '',
  '**Tiêu đề:** Bài 1. Tổng hiệu',
  '',
  '**Đề:**',
  '````',
  'Nhập `a`, `b`.',
  '## không phải bài mới',
  '````',
  '',
  '| # | Input | Output |',
  '|---|---|---|',
  '| ★1 | `3 2` | `5` ⏎ `1` |',
  '| 2 | `1 | 2` | `x` |',
  '',
  '**Lời giải mẫu:**',
  '```cpp',
  '| 9 | `no` | `no` |',
  '```',
].join('\n');

describe('parseProblemsMarkdown', () => {
  it('đọc tiêu đề, đề, test nhiều dòng và bỏ qua lời giải', () => {
    const [p, ...rest] = parseProblemsMarkdown(ONE, DEF);
    expect(rest).toEqual([]);
    expect(p.warnings).toEqual([]);
    expect(p.problem).toMatchObject({ title: 'Bài 1. Tổng hiệu', languages: ['cpp'], timeLimitMs: 1000, testVisibility: 'sample' });
    expect(p.problem.statementMd).toBe('Nhập `a`, `b`.\n## không phải bài mới');
    expect(p.problem.tests).toEqual([
      { input: '3 2', expectedOutput: '5\n1', isSample: true },
      { input: '1 | 2', expectedOutput: 'x', isSample: false },
    ]);
  });

  it('CRLF và BOM cho kết quả như LF', () => {
    expect(parseProblemsMarkdown('\uFEFF' + ONE.replace(/\n/g, '\r\n'), DEF)).toEqual(parseProblemsMarkdown(ONE, DEF));
  });

  it('nhận cài đặt riêng của bài', () => {
    const [p] = parseProblemsMarkdown(
      '## A\n**Ngôn ngữ:** C++, Python\n**Thời gian:** 2000\n**Hiện test:** tất cả\n**Đề:** Tính tổng\n| ★1 | `1` | `1` |',
      DEF,
    );
    expect(p.problem).toMatchObject({ title: 'A', statementMd: 'Tính tổng', languages: ['cpp', 'python'], timeLimitMs: 2000, testVisibility: 'all' });
  });

  it('cảnh báo bài thiếu test, bỏ mục không phải bài', () => {
    const r = parseProblemsMarkdown('## Hướng dẫn\nchữ\n## B\n**Đề:** x', DEF);
    expect(r).toHaveLength(1);
    expect(r[0].warnings).toContain('chưa có test');
  });
});
