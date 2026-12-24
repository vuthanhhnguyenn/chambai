"use client";

import CodeMirror, { type ReactCodeMirrorProps } from "@uiw/react-codemirror";
import { languageExtension } from "@/components/code-lang";

/** CodeMirror nặng nên chỉ nạp qua next/dynamic (xem CodeEditor, CodeView). */
export default function CodeMirrorBox({
  language,
  ...props
}: Omit<ReactCodeMirrorProps, "extensions"> & { language: "cpp" | "python" }) {
  return <CodeMirror {...props} extensions={[languageExtension(language)]} />;
}
