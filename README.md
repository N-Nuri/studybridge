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
- [x] Tuần 1 — Khởi tạo repo, cấu trúc monorepo, user stories, môi trường DB
- [ ] Tuần 2–3 — Backend: auth, RBAC
- [ ] Tuần 4–5 — Frontend: giao diện, luồng xác thực
- [ ] Tuần 6–8 — Hồ sơ gia sư, tìm kiếm, đặt lịch
- [ ] Tuần 9–10 — Chat & thông báo real-time
- [ ] Tuần 11 — Thanh toán (Stripe)
- [ ] Tuần 12 — Đánh giá & admin dashboard
- [ ] Tuần 13–16 — Testing, CI/CD, triển khai

## Tài liệu
- [User stories](docs/user-stories.md)
