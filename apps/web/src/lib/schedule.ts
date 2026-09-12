/**
 * Cùng quy ước với backend (apps/api/src/lib/timezone.ts): mọi khung giờ hiển thị
 * và gửi lên server đều tính theo giờ Việt Nam (UTC+7, không có DST).
 * Frontend và backend là 2 runtime riêng nên phải tự lặp lại quy tắc này ở đây,
 * thay vì import chung — chấp nhận trùng lặp nhỏ để giữ 2 app độc lập.
 */
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function vnDateStr(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** count ngày dương lịch sắp tới (bắt đầu từ ngày mai theo giờ VN) rơi vào đúng dayOfWeek. */
export function nextOccurrences(dayOfWeek: number, count = 4): string[] {
  const results: string[] = [];
  let cursor = new Date(Date.now() + VN_OFFSET_MS + 24 * 60 * 60 * 1000);
  while (results.length < count) {
    if (cursor.getUTCDay() === dayOfWeek) {
      results.push(vnDateStr(cursor));
    }
    cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000);
  }
  return results;
}

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function toHHMM(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${pad(h)}:${pad(m)}`;
}

/** Mốc bắt đầu cách nhau 30 phút, nằm trong [start, end). */
export function startTimeOptions(start: string, end: string): string[] {
  const options: string[] = [];
  for (let t = toMinutes(start); t + 30 <= toMinutes(end); t += 30) {
    options.push(toHHMM(t));
  }
  return options;
}

const DURATION_CHOICES_MIN = [30, 60, 90, 120];

export function durationOptionsMinutes(startTime: string, slotEnd: string): number[] {
  const remaining = toMinutes(slotEnd) - toMinutes(startTime);
  return DURATION_CHOICES_MIN.filter((d) => d <= remaining);
}

/** date: "YYYY-MM-DD" (VN), time: "HH:mm" (VN) -> ISO string có offset +07:00 */
export function toVnIso(date: string, time: string): string {
  return `${date}T${time}:00+07:00`;
}

export function formatVnDateTime(iso: string): string {
  return new Date(iso).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
