# StudyBridge

Nền tảng đặt lịch học 1-kèm-1 giữa học viên và gia sư — dự án cá nhân học full-stack.

## Kiến trúc
- `apps/web` — Frontend (Next.js + TypeScript) — scaffold ở Tuần 4–5
- `apps/api` — Backend (Express + Prisma) — scaffold ở Tuần 2–3
- PostgreSQL + Redis chạy qua Docker Compose cho môi trường dev

## Chạy môi trường dev (database)
```bash
docker compose up -d
```
Kiểm tra container đang chạy:
```bash
docker compose ps
```

## Trạng thái
- [x] Tuần 1 — Khởi tạo repo, cấu trúc monorepo, user stories, class diagram, ERD, môi trường DB
- [x] Tuần 2 — Backend: Prisma schema, JWT auth (register/login/refresh), RBAC middleware
- [x] Tuần 3 — Hồ sơ gia sư (tạo/cập nhật, gán môn dạy), danh sách môn học, tìm kiếm theo môn/giá
- [x] Tuần 4–5 — Frontend Next.js: đăng ký/đăng nhập/dashboard, kết nối API thật
- [x] Tuần 6 — Giao diện tìm kiếm gia sư (lọc theo môn/giá) + trang chi tiết
- [x] Tuần 7–8 — Đặt lịch đầy đủ: hồ sơ gia sư, giờ rảnh, đặt lịch, chống trùng giờ, xác nhận/hoàn thành/huỷ
- [x] Tuần 9–10 — Chat real-time theo booking + thông báo đẩy (Socket.io)
- [x] Tuần 11 — Thanh toán VNPay (sandbox): tạo link, kiểm tra chữ ký, IPN/Return URL, hoàn tiền khi huỷ lịch, hoá đơn PDF (pdfkit + font DejaVu để có đủ dấu tiếng Việt)
- [ ] Tuần 4–5 — Frontend: giao diện, luồng xác thực
- [ ] Tuần 6–8 — Hồ sơ gia sư, tìm kiếm, đặt lịch
- [ ] Tuần 9–10 — Chat & thông báo real-time
- [ ] Tuần 11 — Thanh toán (Stripe)
- [x] Tuần 12 — Đánh giá sao sau buổi học (điểm trung bình, lọc theo điểm), admin dashboard (thống kê, biểu đồ 14 ngày, quản lý và khoá người dùng)
- [ ] Tuần 13–16 — Testing, CI/CD, triển khai

## Chạy backend (apps/api)

Database mặc định dùng Postgres qua Docker (`docker compose up -d`). Nếu Docker Desktop gặp sự cố trên máy bạn, có thể dùng PostgreSQL cài trực tiếp thay thế — chỉ cần đổi `DATABASE_URL` trong `apps/api/.env` trỏ tới instance đó (tạo database tên `studybridge` trước), phần code không cần đổi gì.

```bash
docker compose up -d              # (tuỳ chọn) bật Postgres + Redis qua Docker
cd apps/api
npm install
npx prisma migrate deploy         # áp dụng migration có sẵn vào DB mới
npm run dev                       # http://localhost:4000
npm test                          # chạy unit test
```

## Chạy frontend (apps/web)
```bash
cd apps/web
npm install
npm run dev                       # http://localhost:3000 (cần backend chạy song song ở :4000)
```

## Tài liệu
- [User stories](docs/user-stories.md)
- [Class diagram](docs/studybridge-class-diagram.drawio)
- [ERD](docs/studybridge-erd.drawio)
