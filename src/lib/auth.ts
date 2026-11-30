import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

export type Profile = {
  id: string;
  username: string;
  display_name: string;
  role: "teacher" | "student";
  is_active: boolean;
};

const USERNAME_RE = /^[a-z0-9_.-]{3,30}$/;

export function isValidUsername(u: string): boolean {
  return USERNAME_RE.test(u);
}

export function usernameToEmail(username: string): string {
  const domain = process.env.STUDENT_EMAIL_DOMAIN || "hocsinh.local";
  return `${username.toLowerCase()}@${domain}`;
}

export function isResponse(x: unknown): x is Response {
  return x instanceof Response;
}

/** Profile của người đang đăng nhập, hoặc null nếu chưa đăng nhập / không có profile / bị khóa. */
export async function getCurrentProfile(): Promise<Profile | null> {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("profiles")
    .select("id, username, display_name, role, is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (!data || !data.is_active) return null;
  return data as Profile;
}

export async function requireStudent(): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/dang-nhap");
  if (profile.role !== "student") redirect("/admin");
  return profile;
}

export async function requireTeacher(): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/dang-nhap");
  if (profile.role !== "teacher") redirect("/");
  return profile;
}

function jsonError(error: string, status: number): Response {
  return Response.json({ error }, { status });
}

export async function requireStudentApi(): Promise<Profile | Response> {
  const profile = await getCurrentProfile();
  if (!profile) return jsonError("Chưa đăng nhập", 401);
  if (profile.role !== "student") return jsonError("Không có quyền", 403);
  return profile;
}

export async function requireTeacherApi(): Promise<Profile | Response> {
  const profile = await getCurrentProfile();
  if (!profile) return jsonError("Chưa đăng nhập", 401);
  if (profile.role !== "teacher") return jsonError("Không có quyền", 403);
  return profile;
}
