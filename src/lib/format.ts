const TZ = 'Asia/Ho_Chi_Minh';

function parts(d: Date, opts: Intl.DateTimeFormatOptions): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hourCycle: 'h23', ...opts }).formatToParts(d)) {
    out[p.type] = p.value;
  }
  return out;
}

const WEEKDAYS: Record<string, string> = {
  Mon: 'thứ Hai',
  Tue: 'thứ Ba',
  Wed: 'thứ Tư',
  Thu: 'thứ Năm',
  Fri: 'thứ Sáu',
  Sat: 'thứ Bảy',
  Sun: 'Chủ nhật',
};

/** "Hạn {thứ}, {HH:mm}" */
export function formatDue(d: Date): string {
  const p = parts(d, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  return `Hạn ${WEEKDAYS[p.weekday] ?? ''}, ${p.hour}:${p.minute}`;
}

/** "dd/MM HH:mm" */
export function formatDateTime(d: Date): string {
  const p = parts(d, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return `${p.day}/${p.month} ${p.hour}:${p.minute}`;
}
