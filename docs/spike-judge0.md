# Spike Judge0 (RapidAPI)

**Trạng thái: chưa chạy (cần key RapidAPI).** Các mục kết quả bên dưới để trống, điền sau khi chạy.

## Script đo gì

`scripts/spike-judge0.ts` đo:

1. `GET {JUDGE0_BASE_URL}/languages`: in id và tên các ngôn ngữ chứa "C++" và "Python".
2. 3 submission C++ (`a+b`) qua `POST /submissions?base64_encoded=true&wait=true`: thời gian từng lần và tổng.
3. 1 chương trình Python lỗi cú pháp: in `status.id` và `stderr` đã giải mã.
4. Các header phản hồi chứa `ratelimit` sau mỗi lần gọi (so trước và sau để biết mỗi lần gọi trừ bao nhiêu quota, và giờ reset).

Thiếu `JUDGE0_API_KEY` thì script thoát với thông báo rõ ràng.

## Giả định mặc định (chưa kiểm chứng)

- ID ngôn ngữ: C++ = 54, Python = 71 (`JUDGE0_LANG_CPP`, `JUDGE0_LANG_PYTHON` trong `.env.example`).
- Ngày quota tính theo UTC (giờ reset của RapidAPI chưa xác nhận).
- Mỗi submission `wait=true` trừ 1 quota (chưa xác nhận).

## Lệnh chạy

Đặt `JUDGE0_API_KEY` (và các biến `JUDGE0_*` khác nếu cần) vào `.env.local`, rồi:

```bash
npx tsx --env-file=.env.local scripts/spike-judge0.ts
```

## Kết quả (điền sau khi chạy)

- ID ngôn ngữ thật (C++, Python): _chưa có_
- Mỗi lần gọi trừ bao nhiêu quota: _chưa có_
- Giờ reset quota: _chưa có_
- Thời gian 3 lần gọi C++ (từng lần, tổng): _chưa có_
- `status.id` của Python lỗi cú pháp: _chưa có_

Việc cần làm sau khi có kết quả:

- Nếu ID khác 54/71, sửa mặc định trong `.env.example`.
- Nếu tổng 3 lần gọi vượt 8 giây, ghi chú để Task 6 dùng batch và poll.
