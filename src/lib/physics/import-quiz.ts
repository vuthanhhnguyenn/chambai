// Parse a Physics quiz written in the Markdown "paste format" into form data.
// Pure (no server/browser APIs) so it runs in the admin form and in tests.
//
// Recognised format (one block per question):
//   **Tiêu đề:** `...`            (optional, anywhere before the first question)
//   **Mô tả (markdown):** `...`   (optional; value may sit on the next line)
//   ## Câu 1 (Trắc nghiệm)        or  ## Câu 1 (Điền đáp án)
//   **Đề:** ...                   (prompt, may span several lines)
//   - A. ...  - B. ...            (MCQ options, A–F)
//   **Đáp án đúng:** B            (MCQ)   |   **Đáp án:** `60`  (fill)
//   **Ghi chú:** ...              (optional)
//   **Ảnh:** https://...          (optional)
//   **Thời gian tối thiểu:** 40   (optional, seconds)
//   **Lời giải:** ...             (optional, may span several lines)

export type ImportedOption = { id: string; text: string };

export type ImportedQuestion = {
  kind: "mcq" | "fill";
  prompt_md: string;
  note_md: string;
  image_url: string | null;
  options: ImportedOption[];
  correct_answer: string;
  explanation_md: string;
  min_seconds: number | null;
};

export type ImportResult = {
  title: string;
  description_md: string;
  questions: ImportedQuestion[];
  /** Human-readable problems, e.g. "Câu 3: chưa có đáp án đúng". */
  warnings: string[];
};

const QUESTION_HEADING = /^#{1,4}\s*Câu\s+(\d+)\b(.*)$/i;
const ANY_HEADING = /^#{1,4}\s+/;
const OPTION_LINE = /^\s*(?:[-*+]\s*)?([A-F])\s*[.)]\s+(.*)$/;
const FIELD = /^\s*\*\*([^*:]+?)\s*(?:\([^)]*\))?\s*:\s*\*\*\s*(.*)$/;

type Field = "prompt" | "answer" | "correct" | "note" | "image" | "min" | "explain" | "title" | "desc";

function fieldOf(label: string): Field | null {
  const l = label.toLowerCase().normalize("NFC").trim();
  if (l === "đề" || l === "đề bài" || l === "câu hỏi" || l === "nội dung") return "prompt";
  if (l === "đáp án đúng") return "correct";
  if (l === "đáp án") return "answer";
  if (l === "ghi chú" || l === "gợi ý") return "note";
  if (l === "ảnh" || l === "hình") return "image";
  if (l.startsWith("thời gian tối thiểu")) return "min";
  if (l === "lời giải" || l === "giải") return "explain";
  if (l === "tiêu đề") return "title";
  if (l.startsWith("mô tả")) return "desc";
  return null;
}

function stripTicks(s: string): string {
  const t = s.trim();
  const m = t.match(/^`+([^`]*)`+/);
  return (m ? m[1] : t).trim();
}

function tidy(lines: string[]): string {
  // Drop trailing separators / blank lines; put a blank line before "a) ...", "b) ..."
  // so Đúng/Sai statements render on separate lines in Markdown.
  const out: string[] = [];
  for (const line of lines) {
    if (/^\s*[a-d]\)\s/.test(line) && out.length && out[out.length - 1].trim() !== "") out.push("");
    out.push(line);
  }
  while (out.length && (out[out.length - 1].trim() === "" || /^\s*-{3,}\s*$/.test(out[out.length - 1]))) out.pop();
  while (out.length && out[0].trim() === "") out.shift();
  return out.join("\n").trim();
}

function parseQuestion(num: number, heading: string, body: string[], warnings: string[]): ImportedQuestion {
  const h = heading.toLowerCase();
  let kind: "mcq" | "fill" | null = h.includes("trắc nghiệm") ? "mcq" : h.includes("điền") || h.includes("trả lời ngắn") || h.includes("đúng/sai") ? "fill" : null;

  const buckets: Record<"prompt" | "note" | "explain", string[]> = { prompt: [], note: [], explain: [] };
  const options: ImportedOption[] = [];
  let answer = "";
  let image: string | null = null;
  let minSeconds: number | null = null;
  let current: keyof typeof buckets | null = "prompt";

  for (const line of body) {
    const f = line.match(FIELD);
    const field = f ? fieldOf(f[1]) : null;
    if (f && field) {
      const rest = f[2];
      if (field === "prompt" || field === "note" || field === "explain") {
        current = field;
        if (rest.trim()) buckets[field].push(rest);
      } else {
        current = null;
        if (field === "answer" || field === "correct") answer = stripTicks(rest);
        else if (field === "image") image = stripTicks(rest) || null;
        else if (field === "min") {
          const n = parseInt(stripTicks(rest), 10);
          minSeconds = Number.isFinite(n) ? Math.min(600, Math.max(1, n)) : null;
        }
      }
      continue;
    }
    const o = current === "prompt" ? line.match(OPTION_LINE) : null;
    if (o) {
      options.push({ id: o[1].toUpperCase(), text: o[2].trim() });
      continue;
    }
    if (current) buckets[current].push(line);
  }

  if (!kind) kind = options.length >= 2 ? "mcq" : "fill";
  const prompt = tidy(buckets.prompt);
  if (!prompt) warnings.push(`Câu ${num}: thiếu nội dung đề.`);

  if (kind === "mcq") {
    answer = answer.replace(/[^A-Fa-f]/g, "").slice(0, 1).toUpperCase();
    if (options.length < 2) warnings.push(`Câu ${num}: trắc nghiệm nhưng có ít hơn 2 phương án.`);
    if (!answer) warnings.push(`Câu ${num}: chưa có đáp án đúng.`);
    else if (!options.some((op) => op.id === answer)) warnings.push(`Câu ${num}: đáp án đúng ${answer} không có trong các phương án.`);
  } else if (!answer) {
    warnings.push(`Câu ${num}: chưa có đáp án.`);
  }

  return {
    kind,
    prompt_md: prompt,
    note_md: tidy(buckets.note),
    image_url: image,
    options: kind === "mcq" ? options : [],
    correct_answer: answer,
    explanation_md: tidy(buckets.explain),
    min_seconds: minSeconds,
  };
}

export function parseQuizMarkdown(raw: string): ImportResult {
  const lines = raw.replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n");
  const warnings: string[] = [];
  const questions: ImportedQuestion[] = [];
  let title = "";
  let description = "";
  let firstH1 = "";
  let pendingDesc = false;

  let i = 0;
  // Header part: everything before the first "## Câu N".
  for (; i < lines.length && !QUESTION_HEADING.test(lines[i]); i++) {
    const line = lines[i];
    if (!firstH1 && /^#\s+/.test(line)) firstH1 = line.replace(/^#\s+/, "").trim();
    const f = line.replace(/^\s*[-*]\s+/, "").match(FIELD);
    const field = f ? fieldOf(f[1]) : null;
    if (field === "title") title = stripTicks(f![2]);
    else if (field === "desc") {
      description = stripTicks(f![2]);
      pendingDesc = !description;
    } else if (pendingDesc && line.trim()) {
      description = stripTicks(line);
      pendingDesc = false;
    }
  }

  while (i < lines.length) {
    const m = lines[i].match(QUESTION_HEADING);
    if (!m) {
      i++;
      continue;
    }
    const body: string[] = [];
    let j = i + 1;
    for (; j < lines.length && !ANY_HEADING.test(lines[j]); j++) body.push(lines[j]);
    questions.push(parseQuestion(questions.length + 1, m[2], body, warnings));
    i = j;
  }

  if (!questions.length) warnings.push('Không tìm thấy câu hỏi nào. Mỗi câu phải bắt đầu bằng dòng "## Câu 1 (Trắc nghiệm)" hoặc "## Câu 1 (Điền đáp án)".');
  return { title: title || firstH1, description_md: description, questions, warnings };
}
