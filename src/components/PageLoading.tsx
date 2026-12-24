/** Khung chờ hiện ngay khi bấm chuyển trang. */
export function PageLoading() {
  return (
    <div className="animate-pulse space-y-6" role="status" aria-label="Đang tải">
      <div className="h-8 w-56 rounded-lg bg-muted" />
      <div className="space-y-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-14 rounded-2xl bg-muted" />
        ))}
      </div>
    </div>
  );
}
