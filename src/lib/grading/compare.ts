/** CRLF -> LF, bỏ khoảng trắng cuối mỗi dòng, bỏ dòng trống cuối. Dòng trống đầu vẫn tính. */
export function normalizeOutput(s: string): string {
  const lines = s
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+$/, ''));
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines.join('\n');
}

export function outputsMatch(expected: string, actual: string): boolean {
  return normalizeOutput(expected) === normalizeOutput(actual);
}
