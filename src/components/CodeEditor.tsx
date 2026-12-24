"use client";

import dynamic from "next/dynamic";

const CodeMirrorBox = dynamic(() => import("@/components/CodeMirrorBox"), {
  ssr: false,
  loading: () => <div className="h-90 animate-pulse bg-muted" />,
});

export function CodeEditor({
  value,
  onChange,
  language,
}: {
  value: string;
  onChange: (v: string) => void;
  language: "cpp" | "python";
}) {
  return (
    <div className="overflow-hidden rounded-2xl border" data-testid="code-editor">
      <CodeMirrorBox
        value={value}
        onChange={onChange}
        height="360px"
        language={language}
        basicSetup={{ lineNumbers: true, foldGutter: false }}
        style={{ fontSize: 15 }}
      />
    </div>
  );
}
