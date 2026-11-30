/**
 * Tạo tài khoản giáo viên. Chạy:
 *   npx tsx --env-file=.env.local scripts/create-teacher.ts <username> <password> "<Tên hiển thị>"
 * Không import module `server-only` (script chạy ngoài Next).
 */
import { createClient } from "@supabase/supabase-js";

const USERNAME_RE = /^[a-z0-9_.-]{3,30}$/;

async function main() {
  const [rawUsername, password, displayName] = process.argv.slice(2);
  if (!rawUsername || !password || !displayName) {
    console.error('Cách dùng: create-teacher.ts <username> <password> "<Tên hiển thị>"');
    process.exit(1);
  }
  const username = rawUsername.toLowerCase();
  if (!USERNAME_RE.test(username)) {
    console.error("Tên đăng nhập chỉ gồm chữ thường, số, _ . - (3-30 ký tự).");
    process.exit(1);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("Thiếu NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY trong .env.local.");
    process.exit(1);
  }

  const supabase = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const domain = process.env.STUDENT_EMAIL_DOMAIN || "hocsinh.local";

  const { data, error } = await supabase.auth.admin.createUser({
    email: `${username}@${domain}`,
    password,
    email_confirm: true,
  });
  if (error || !data.user) {
    console.error("Không tạo được user:", error?.message);
    process.exit(1);
  }

  const { error: profileError } = await supabase.from("profiles").insert({
    id: data.user.id,
    username,
    display_name: displayName,
    role: "teacher",
  });
  if (profileError) {
    await supabase.auth.admin.deleteUser(data.user.id);
    console.error("Không tạo được profile (đã hoàn tác user):", profileError.message);
    process.exit(1);
  }

  console.log(`Đã tạo giáo viên "${username}" (${displayName}).`);
}

main();
