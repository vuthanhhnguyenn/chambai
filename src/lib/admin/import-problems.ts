// Đọc file .md chứa nhiều bài Tin thành dữ liệu tạo bài. Hàm thuần, chạy được ở trình duyệt.
import type { ProblemInput } from './problems';
import type { TestVisibility } from '@/lib/grading/visibility';

export type ImportDefaults = { languages: ProblemInput['languages']; testVisibility: TestVisibility };
export type ImportedProblem = { problem: ProblemInput; warnings: string[] };

const HEADING = /^##\s+(.+?)\s*$/;
const FIELD = /^\s*\*\*([^*:]+?)\s*(?:\([^)]*\))?\s*:\s*\*\*\s*(.*)$/;
const FENCE = /^\s*(`{3,}|~{3,})/;
const MAX_TESTS = 20;

/** Ô bảng test: các đoạn trong backtick, mỗi đoạn một dòng ("`22` ⏎ `12`"). */
function cellText(cell: string): string {
  const parts = [...cell.matchAll(/`([^`]*)`/g)].map((m) => m[1]);
  return parts.length ? parts.join('\n') : cell.trim().split(/\s*(?:⏎|<br\s*\/?>)\s*/i).join('\n');
}

function splitRow(line: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inCode = false;
  for (const ch of line.trim().replace(/^\|/, '').replace(/\|$/, '')) {
    if (ch === '`') inCode = !inCode;
    if (ch === '|' && !inCode) {
      cells.push(cur);
      cur = '';
    } else cur += ch;
  }
  cells.push(cur);
  return cells.map((c) => c.trim());
}

function parseLanguages(s: string): ProblemInput['languages'] {
  const out: ProblemInput['languages'] = [];
  if (/c\+\+|cpp/i.test(s)) out.push('cpp');
  if (/python/i.test(s)) out.push('python');
  return out;
}

function parseVisibility(s: string): TestVisibility | null {
  const t = s.toLowerCase().normalize('NFC');
  if (/tất cả|all/.test(t)) return 'all';
  if (/ẩn|không|none/.test(t)) return 'none';
  if (/mẫu|sample/.test(t)) return 'sample';
  return null;
}

function parseBlock(heading: string, lines: string[], defaults: ImportDefaults): ImportedProblem | null {
  let title = heading;
  let statement: string | null = null;
  let languages = defaults.languages;
  let testVisibility = defaults.testVisibility;
  let timeLimitMs = 1000;
  const tests: ProblemInput['tests'] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const f = line.match(FIELD);
    const label = f?.[1].toLowerCase().normalize('NFC').trim();
    const value = f?.[2].trim() ?? '';
    if (label === 'tiêu đề') {
      if (value) title = value.replace(/^`(.*)`$/, '$1');
    } else if (label === 'đề' || label === 'đề bài') {
      let j = i + 1;
      while (!value && j < lines.length && lines[j].trim() === '') j++;
      const fence = value ? null : lines[j]?.match(FENCE)?.[1];
      const body: string[] = [];
      if (fence) {
        for (j++; j < lines.length && lines[j].trim() !== fence; j++) body.push(lines[j]);
        i = j;
      } else {
        if (value) body.push(value);
        for (j = i + 1; j < lines.length && !FIELD.test(lines[j]) && !/^\s*\|/.test(lines[j]); j++) body.push(lines[j]);
        i = j - 1;
      }
      statement = body.join('\n').trim();
    } else if (label === 'ngôn ngữ') {
      const l = parseLanguages(value);
      if (l.length) languages = l;
    } else if (label === 'thời gian' || label === 'giới hạn thời gian') {
      const n = parseInt(value.replace(/`/g, ''), 10);
      if (Number.isFinite(n)) timeLimitMs = Math.min(5000, Math.max(100, n));
    } else if (label === 'hiện test') {
      testVisibility = parseVisibility(value) ?? testVisibility;
    } else if (FENCE.test(line)) {
      // Khối code khác (lời giải mẫu): bỏ qua.
      const fence = line.match(FENCE)![1];
      for (i++; i < lines.length && lines[i].trim() !== fence; i++);
    } else if (/^\s*\|/.test(line)) {
      const cells = splitRow(line);
      if (cells.length >= 3 && /^[★*]?\s*\d+\s*[★*]?$/.test(cells[0])) {
        tests.push({ input: cellText(cells[1]), expectedOutput: cellText(cells[2]), isSample: /[★*]/.test(cells[0]) });
      }
    }
  }

  // Mục "##" không phải bài tập (hướng dẫn, bảng tổng hợp...).
  if (statement === null && tests.length === 0) return null;

  const warnings: string[] = [];
  if (!statement) warnings.push('thiếu đề bài');
  if (tests.length === 0) warnings.push('chưa có test');
  if (tests.length > MAX_TESTS) warnings.push(`có ${tests.length} test, chỉ lấy ${MAX_TESTS} test đầu`);
  if (tests.length > 0 && !tests.some((t) => t.isSample)) warnings.push('chưa có test mẫu (★)');
  const blank = tests.findIndex((t) => t.expectedOutput.trim() === '');
  if (blank >= 0) warnings.push(`test ${blank + 1} trống output`);

  return {
    problem: {
      title: title.slice(0, 200),
      statementMd: statement ?? '',
      languages,
      timeLimitMs,
      memoryLimitKb: 262144,
      testVisibility,
      tests: tests.slice(0, MAX_TESTS),
    },
    warnings,
  };
}

export function parseProblemsMarkdown(raw: string, defaults: ImportDefaults): ImportedProblem[] {
  const lines = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const out: ImportedProblem[] = [];
  let heading: string | null = null;
  let body: string[] = [];
  let fence: string | null = null;
  const flush = () => {
    const p = heading === null ? null : parseBlock(heading, body, defaults);
    if (p) out.push(p);
  };
  for (const line of lines) {
    // "## " bên trong khối ``` không phải tiêu đề bài mới.
    const f: string | undefined = line.match(FENCE)?.[1];
    if (fence !== null) {
      if (line.trim() === fence) fence = null;
    } else if (f) fence = f;
    const h: RegExpMatchArray | null = fence === null && !f ? line.match(HEADING) : null;
    if (h) {
      flush();
      heading = h[1];
      body = [];
    } else body.push(line);
  }
  flush();
  return out;
}
