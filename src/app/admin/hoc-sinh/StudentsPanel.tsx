"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { StudentRow } from "@/lib/admin/students";
import { createStudent, resetStudentPassword, setStudentActive } from "./actions";

const ERRORS = {
  invalid_username: "Tên đăng nhập gồm 3-20 ký tự: chữ thường không dấu, số hoặc dấu gạch dưới.",
  username_taken: "Tên đăng nhập này đã có người dùng.",
  weak_password: "Mật khẩu cần ít nhất 6 ký tự.",
} as const;

export function StudentsPanel({ students }: { students: StudentRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [resetFor, setResetFor] = useState<StudentRow | null>(null);
  const [newPassword, setNewPassword] = useState("");

  function add(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const r = await createStudent({ username, displayName, password });
      if (!r.ok) {
        toast.error(ERRORS[r.error]);
        return;
      }
      toast.success("Đã thêm học sinh");
      setUsername("");
      setDisplayName("");
      setPassword("");
      router.refresh();
    });
  }

  function reset() {
    if (!resetFor) return;
    const id = resetFor.id;
    startTransition(async () => {
      const r = await resetStudentPassword(id, newPassword);
      if (!r.ok) {
        toast.error(ERRORS[r.error]);
        return;
      }
      toast.success("Đã đặt lại mật khẩu");
      setResetFor(null);
      setNewPassword("");
    });
  }

  function toggle(s: StudentRow) {
    startTransition(async () => {
      await setStudentActive(s.id, !s.is_active);
      router.refresh();
    });
  }

  return (
    <div className="space-y-8">
      <form onSubmit={add} className="grid max-w-3xl gap-3 rounded-xl border bg-card p-4 sm:grid-cols-4">
        <h2 className="font-bold sm:col-span-4">Thêm học sinh</h2>
        <div className="space-y-1">
          <Label htmlFor="new-username">Tên đăng nhập</Label>
          <Input id="new-username" value={username} onChange={(e) => setUsername(e.target.value)} autoCapitalize="none" required />
        </div>
        <div className="space-y-1">
          <Label htmlFor="new-display">Tên hiển thị</Label>
          <Input id="new-display" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
        </div>
        <div className="space-y-1">
          <Label htmlFor="new-password">Mật khẩu</Label>
          <Input id="new-password" type="text" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        <div className="flex items-end">
          <Button type="submit" disabled={pending}>
            Thêm học sinh
          </Button>
        </div>
      </form>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Tên đăng nhập</TableHead>
            <TableHead>Tên hiển thị</TableHead>
            <TableHead>Trạng thái</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {students.map((s) => (
            <TableRow key={s.id}>
              <TableCell className="font-mono">{s.username}</TableCell>
              <TableCell>{s.display_name}</TableCell>
              <TableCell>
                <Badge variant={s.is_active ? "secondary" : "destructive"}>
                  {s.is_active ? "Đang hoạt động" : "Đã khóa"}
                </Badge>
              </TableCell>
              <TableCell className="space-x-2 text-right">
                <Button type="button" variant="outline" size="sm" onClick={() => setResetFor(s)}>
                  Đặt lại mật khẩu
                </Button>
                <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => toggle(s)}>
                  {s.is_active ? "Khóa" : "Mở khóa"}
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={resetFor !== null} onOpenChange={(o) => !o && setResetFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Đặt lại mật khẩu cho {resetFor?.username}</DialogTitle>
          </DialogHeader>
          <div className="space-y-1">
            <Label htmlFor="reset-password">Mật khẩu mới</Label>
            <Input id="reset-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" disabled={pending} onClick={reset}>
              Đặt lại mật khẩu
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
