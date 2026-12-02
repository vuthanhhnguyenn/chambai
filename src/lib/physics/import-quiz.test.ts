import { describe, expect, it } from "vitest";
import { parseQuizMarkdown } from "./import-quiz";

const SAMPLE = [
  "# Đề ôn",
  "- **Tiêu đề:** `T`",
  "- **Mô tả (markdown):**",
  "  `D`",
  "",
  "## Câu 1 (Trắc nghiệm)",
  "**Đề:** Hỏi $x$",
  "- A. a",
  "- B. b",
  "- C. c",
  "- D. d",
  "**Đáp án đúng:** C",
  "**Lời giải:** vì vậy",
  "---",
  "## Câu 2 (Điền đáp án)",
  "**Đề:** Tính",
  "**Đáp án:** `2,8` (chấp nhận 2.8)",
  "**Thời gian tối thiểu:** 45",
].join("\n");

describe("parseQuizMarkdown", () => {
  it("parses mcq and fill", () => {
    const r = parseQuizMarkdown(SAMPLE);
    expect(r.title).toBe("T");
    expect(r.description_md).toBe("D");
    expect(r.warnings).toEqual([]);
    expect(r.questions).toHaveLength(2);
    expect(r.questions[0]).toMatchObject({ kind: "mcq", correct_answer: "C", prompt_md: "Hỏi $x$", explanation_md: "vì vậy" });
    expect(r.questions[0].options).toHaveLength(4);
    expect(r.questions[1]).toMatchObject({ kind: "fill", correct_answer: "2,8", min_seconds: 45, options: [] });
  });

  it("handles CRLF and BOM", () => {
    const r = parseQuizMarkdown("﻿" + SAMPLE.replace(/\n/g, "\r\n"));
    expect(r.title).toBe("T");
    expect(r.questions).toHaveLength(2);
    expect(r.questions[0].correct_answer).toBe("C");
  });

  it("ends a block at a section heading", () => {
    const r = parseQuizMarkdown("## Câu 1 (Điền đáp án)\n**Đề:** a\n**Đáp án:** `1`\n**Lời giải:** x\n\n# PHẦN II\nchữ rác\n## Câu 2 (Điền đáp án)\n**Đề:** b\n**Đáp án:** `2`");
    expect(r.questions).toHaveLength(2);
    expect(r.questions[0].explanation_md).toBe("x");
  });

  it("keeps leading zeros", () => {
    const r = parseQuizMarkdown("## Câu 1 (Điền đáp án)\n**Đề:** a\n**Đáp án:** `0110`");
    expect(r.questions[0].correct_answer).toBe("0110");
  });

  it("splits true/false statements", () => {
    const r = parseQuizMarkdown("## Câu 1 (Điền đáp án)\n**Đề:** Mở đầu\na) một\nb) hai\n**Đáp án:** `10`");
    expect(r.questions[0].prompt_md).toContain("Mở đầu\n\na) một\n\nb) hai");
  });

  it("reports warnings", () => {
    const noAns = parseQuizMarkdown("## Câu 1 (Trắc nghiệm)\n**Đề:** q\n- A. a\n- B. b");
    expect(noAns.warnings.join(" ")).toContain("Câu 1");
    const badAns = parseQuizMarkdown("## Câu 1 (Trắc nghiệm)\n**Đề:** q\n- A. a\n- B. b\n**Đáp án đúng:** E");
    expect(badAns.warnings.length).toBeGreaterThan(0);
    const none = parseQuizMarkdown("không có gì");
    expect(none.questions).toHaveLength(0);
    expect(none.warnings).toHaveLength(1);
  });

  it("infers kind and falls back to the H1 title", () => {
    const r = parseQuizMarkdown("# Đề ôn\n## Câu 1\n**Đề:** q\n- A. a\n- B. b\n**Đáp án đúng:** A");
    expect(r.title).toBe("Đề ôn");
    expect(r.questions[0].kind).toBe("mcq");
  });
});
