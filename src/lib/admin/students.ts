import 'server-only';
import { isValidUsername, usernameToEmail } from '@/lib/auth';
import { createAdminSupabase } from '@/lib/supabase/admin';

export const MIN_PASSWORD_LENGTH = 6;

export type CreateStudentError = 'invalid_username' | 'username_taken' | 'weak_password';
export type CreateStudentResult = { ok: true } | { ok: false; error: CreateStudentError };

export type StudentRow = {
  id: string;
  username: string;
  display_name: string;
  is_active: boolean;
};

/** Gọi sau khi đã kiểm tra quyền giáo viên (requireTeacher) ở server action. */
export async function createStudent(i: {
  username: string;
  displayName: string;
  password: string;
}): Promise<CreateStudentResult> {
  if (!isValidUsername(i.username)) return { ok: false, error: 'invalid_username' };
  if (i.password.length < MIN_PASSWORD_LENGTH) return { ok: false, error: 'weak_password' };

  const db = createAdminSupabase();
  const { data: existing, error: qErr } = await db
    .from('profiles')
    .select('id')
    .eq('username', i.username)
    .maybeSingle();
  if (qErr) throw new Error(`check username failed: ${qErr.message}`);
  if (existing) return { ok: false, error: 'username_taken' };

  const { data, error } = await db.auth.admin.createUser({
    email: usernameToEmail(i.username),
    password: i.password,
    email_confirm: true,
  });
  if (error || !data.user) {
    if (error && (error.code === 'email_exists' || error.status === 422)) {
      return { ok: false, error: 'username_taken' };
    }
    throw new Error(`createUser failed: ${error?.message}`);
  }

  const displayName = i.displayName.trim() || i.username;
  const { error: pErr } = await db
    .from('profiles')
    .insert({ id: data.user.id, username: i.username, display_name: displayName, role: 'student' });
  if (pErr) {
    await db.auth.admin.deleteUser(data.user.id);
    if (pErr.code === '23505') return { ok: false, error: 'username_taken' };
    throw new Error(`insert profile failed: ${pErr.message}`);
  }
  return { ok: true };
}

export async function resetStudentPassword(
  id: string,
  password: string,
): Promise<{ ok: true } | { ok: false; error: 'weak_password' }> {
  if (password.length < MIN_PASSWORD_LENGTH) return { ok: false, error: 'weak_password' };
  const { error } = await createAdminSupabase().auth.admin.updateUserById(id, { password });
  if (error) throw new Error(`reset password failed: ${error.message}`);
  return { ok: true };
}

export async function setStudentActive(id: string, active: boolean): Promise<void> {
  const db = createAdminSupabase();
  const { error } = await db.auth.admin.updateUserById(id, {
    ban_duration: active ? 'none' : '876000h',
  });
  if (error) throw new Error(`update ban failed: ${error.message}`);
  const { error: pErr } = await db
    .from('profiles')
    .update({ is_active: active })
    .eq('id', id)
    .eq('role', 'student');
  if (pErr) throw new Error(`update profile failed: ${pErr.message}`);
}

export async function listStudents(opts: { onlyActive?: boolean } = {}): Promise<StudentRow[]> {
  let q = createAdminSupabase()
    .from('profiles')
    .select('id, username, display_name, is_active')
    .eq('role', 'student')
    .order('username');
  if (opts.onlyActive) q = q.eq('is_active', true);
  const { data, error } = await q;
  if (error) throw new Error(`list students failed: ${error.message}`);
  return (data ?? []) as StudentRow[];
}
