/**
 * StudyBridge quy ước: giờ rảnh của gia sư luôn tính theo giờ Việt Nam (UTC+7).
 * Việt Nam không có giờ mùa hè (DST) nên offset cố định +7 là an toàn.
 * Nếu sau này mở rộng đa múi giờ theo từng người dùng, thay hàm này bằng
 * một thư viện chuẩn (date-fns-tz, Luxon) vì lúc đó offset sẽ đổi theo mùa/khu vực.
 */
const VN_OFFSET_MINUTES = 7 * 60;

export type VnWallClock = {
  /** 0 = Chủ nhật ... 6 = Thứ bảy, theo đúng quy ước JS Date.getDay() */
  dayOfWeek: number;
  /** "HH:mm" theo giờ Việt Nam */
  time: string;
};

/** "yyyyMMddHHmmss" theo giờ Việt Nam — định dạng ngày giờ mà VNPay yêu cầu. */
export function formatVnTimestamp(utcInstant: Date): string {
  const s = new Date(utcInstant.getTime() + VN_OFFSET_MINUTES * 60 * 1000);
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${s.getUTCFullYear()}${p(s.getUTCMonth() + 1)}${p(s.getUTCDate())}${p(s.getUTCHours())}${p(s.getUTCMinutes())}${p(s.getUTCSeconds())}`;
}

export function toVnWallClock(utcInstant: Date): VnWallClock {
  const shifted = new Date(utcInstant.getTime() + VN_OFFSET_MINUTES * 60 * 1000);
  const hh = String(shifted.getUTCHours()).padStart(2, "0");
  const mm = String(shifted.getUTCMinutes()).padStart(2, "0");
  return { dayOfWeek: shifted.getUTCDay(), time: `${hh}:${mm}` };
}
