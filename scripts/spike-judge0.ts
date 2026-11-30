/**
 * Spike Judge0 (RapidAPI). Chạy:
 *   npx tsx --env-file=.env.local scripts/spike-judge0.ts
 */
const baseUrl = process.env.JUDGE0_BASE_URL ?? "https://judge0-ce.p.rapidapi.com";
const apiKey = process.env.JUDGE0_API_KEY;
const apiHost = process.env.JUDGE0_API_HOST ?? "judge0-ce.p.rapidapi.com";
const langCpp = Number(process.env.JUDGE0_LANG_CPP ?? 54);
const langPython = Number(process.env.JUDGE0_LANG_PYTHON ?? 71);

if (!apiKey) {
  console.error(
    "Thiếu JUDGE0_API_KEY. Đặt khóa RapidAPI vào .env.local rồi chạy lại:\n" +
      "  npx tsx --env-file=.env.local scripts/spike-judge0.ts",
  );
  process.exit(1);
}

const headers: Record<string, string> = {
  "Content-Type": "application/json",
  "X-RapidAPI-Key": apiKey,
  "X-RapidAPI-Host": apiHost,
};

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
const unb64 = (s: string | null | undefined) =>
  s ? Buffer.from(s, "base64").toString("utf8") : "";

function printRateLimitHeaders(label: string, res: Response) {
  const rows: string[] = [];
  res.headers.forEach((value, name) => {
    if (name.toLowerCase().includes("ratelimit")) rows.push(`  ${name}: ${value}`);
  });
  console.log(`[${label}] header ratelimit:`);
  console.log(rows.length ? rows.join("\n") : "  (không có)");
}

async function listLanguages() {
  const res = await fetch(`${baseUrl}/languages`, { headers });
  if (!res.ok) throw new Error(`GET /languages -> ${res.status} ${await res.text()}`);
  printRateLimitHeaders("languages", res);
  const langs = (await res.json()) as { id: number; name: string }[];
  console.log("\nNgôn ngữ chứa C++ hoặc Python:");
  for (const l of langs) {
    if (l.name.includes("C++") || l.name.includes("Python")) {
      console.log(`  ${l.id}\t${l.name}`);
    }
  }
}

async function submit(sourceCode: string, languageId: number, stdin = "") {
  const t0 = performance.now();
  const res = await fetch(`${baseUrl}/submissions?base64_encoded=true&wait=true`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      source_code: b64(sourceCode),
      language_id: languageId,
      stdin: b64(stdin),
    }),
  });
  const ms = performance.now() - t0;
  if (!res.ok) throw new Error(`POST /submissions -> ${res.status} ${await res.text()}`);
  const body = (await res.json()) as {
    status: { id: number; description: string };
    stdout?: string | null;
    stderr?: string | null;
    compile_output?: string | null;
  };
  return { res, body, ms };
}

const CPP_SUM = `#include <iostream>
int main() { long long a, b; std::cin >> a >> b; std::cout << a + b << std::endl; }
`;
const PY_BAD = `print("hello"\n`;

async function main() {
  await listLanguages();

  console.log("\n3 submission C++ (a+b):");
  const total0 = performance.now();
  for (let i = 1; i <= 3; i++) {
    const { res, body, ms } = await submit(CPP_SUM, langCpp, "2 3\n");
    console.log(
      `  #${i}: ${ms.toFixed(0)} ms, status ${body.status.id} (${body.status.description}), stdout=${JSON.stringify(unb64(body.stdout).trim())}`,
    );
    printRateLimitHeaders(`cpp #${i}`, res);
  }
  console.log(`Tổng 3 lần: ${(performance.now() - total0).toFixed(0)} ms`);

  console.log("\nPython lỗi cú pháp:");
  const { res, body, ms } = await submit(PY_BAD, langPython);
  console.log(`  ${ms.toFixed(0)} ms, status.id=${body.status.id} (${body.status.description})`);
  console.log(`  stderr: ${unb64(body.stderr)}`);
  if (body.compile_output) console.log(`  compile_output: ${unb64(body.compile_output)}`);
  printRateLimitHeaders("python lỗi", res);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
