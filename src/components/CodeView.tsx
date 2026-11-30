"use client";

import CodeMirror from "@uiw/react-codemirror";
import { languageExtension } from "@/components/code-lang";

/** Xem code ở chế độ chỉ đọc (dùng lại ở trang giáo viên, Task 14). */
export function CodeView({ code, language }: { code: string; language: "cpp" | "python" }) {
  return (
    <div className="overflow-hidden rounded-2xl border" data-testid="code-view">
      <CodeMirror
        value={code}
        readOnly
        editable={false}
        maxHeight="480px"
        extensions={[languageExtension(language)]}
        basicSetup={{ lineNumbers: true, foldGutter: false, highlightActiveLine: false }}
        style={{ fontSize: 15 }}
      />
    </div>
  );
}
