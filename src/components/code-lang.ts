import { cpp } from "@codemirror/lang-cpp";
import { python } from "@codemirror/lang-python";

export function languageExtension(language: "cpp" | "python"): ReturnType<typeof cpp> {
  return language === "cpp" ? cpp() : python();
}
