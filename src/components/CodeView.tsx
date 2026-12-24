"use client";

import dynamic from "next/dynamic";

const CodeMirrorBox = dynamic(() => import("@/components/CodeMirrorBox"), {
  ssr: false,
  loading: () => <div className="h-90 animate-pulse bg-muted" />,
});

/** Xem code ở chế độ chỉ đọc (dùng lại ở trang giáo viên, Task 14). */
export function CodeView({ code, language }: { code: string; language: "cpp" | "python" }) {
  return (
    <div className="overflow-hidden rounded-2xl border" data-testid="code-view">
      <CodeMirrorBox
        value={code}
        readOnly
        editable={false}
        maxHeight="480px"
        language={language}
        basicSetup={{ lineNumbers: true, foldGutter: false, highlightActiveLine: false }}
        style={{ fontSize: 15 }}
      />
    </div>
  );
}
