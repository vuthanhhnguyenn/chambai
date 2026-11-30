import { randomUUID } from "node:crypto";
import { isResponse, requireTeacherApi } from "@/lib/auth";
import { createAdminSupabase } from "@/lib/supabase/admin";

const BUCKET = "physics-images";
const MAX_BYTES = 5 * 1024 * 1024;
const EXT_MAP: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

export async function POST(req: Request) {
  const teacher = await requireTeacherApi();
  if (isResponse(teacher)) return teacher;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "Chưa chọn ảnh." }, { status: 400 });
  }
  if (!Object.hasOwn(EXT_MAP, file.type)) {
    return Response.json({ error: "Chỉ hỗ trợ ảnh PNG, JPG, WebP hoặc GIF." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return Response.json({ error: "Ảnh tối đa 5MB." }, { status: 400 });
  }

  const db = createAdminSupabase();
  const { data: bucket } = await db.storage.getBucket(BUCKET);
  if (!bucket) {
    const { error: createErr } = await db.storage.createBucket(BUCKET, { public: true });
    if (createErr) {
      const errWithStatus = createErr as { status?: number; statusCode?: string | number };
      const isConflict =
        errWithStatus.status === 409 ||
        errWithStatus.statusCode === 409 ||
        errWithStatus.statusCode === "409" ||
        createErr.message.toLowerCase().includes("already");
      if (!isConflict) {
        return Response.json({ error: `Không tạo được kho ảnh: ${createErr.message}` }, { status: 500 });
      }
    }
  }

  const ext = EXT_MAP[file.type];
  const path = `${randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadErr } = await db.storage
    .from(BUCKET)
    .upload(path, buffer, { contentType: file.type, upsert: false });
  if (uploadErr) {
    return Response.json({ error: `Tải ảnh thất bại: ${uploadErr.message}` }, { status: 500 });
  }

  const { data: pub } = db.storage.from(BUCKET).getPublicUrl(path);
  return Response.json({ url: pub.publicUrl });
}
