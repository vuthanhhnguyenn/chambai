"use client";

import CodeMirror from "@uiw/react-codemirror";
import { languageExtension } from "@/components/code-lang";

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
      <CodeMirror
        value={value}
        onChange={onChange}
        height="360px"
        extensions={[languageExtension(language)]}
        basicSetup={{ lineNumbers: true, foldGutter: false }}
        style={{ fontSize: 15 }}
      />
    </div>
  );
}
