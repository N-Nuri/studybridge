# StudyBridge

Nền tảng đặt lịch học 1-kèm-1 giữa học viên và gia sư. Dự án cá nhân full-stack: tìm gia sư, đặt lịch chống trùng giờ, chat và thông báo real-time, thanh toán VNPay (sandbox) kèm hoàn tiền và hoá đơn PDF, đánh giá sao, trang quản trị.

![Tìm gia sư](docs/screenshots/02-tim-gia-su.png)

## Dùng thử

Bản chạy công khai: https://n-nuri-studybridge-web.onrender.com (gói miễn phí, lần mở đầu có thể mất khoảng một phút).

| Vai trò | Email | Mật khẩu |
|---|---|---|
| Học viên | `hocvien1@studybridge.demo` | `teststudybridge@123` |
| Gia sư | `quochuy@studybridge.demo` | `teststudybridge@123` |
| Quản trị | `admin@studybridge.dev` | `Admin-Dev-2026!` |

## Tính năng chính

| Nhóm | Nội dung |
|---|---|
| Tài khoản | Đăng ký/đăng nhập JWT (access 15 phút + refresh 7 ngày), phân quyền STUDENT / TUTOR / ADMIN, khoá tài khoản có hiệu lực ngay |
| Gia sư | Hồ sơ, môn dạy, giá theo giờ, giờ rảnh lặp theo tuần (giờ Việt Nam) |
| Tìm kiếm | Lọc theo môn, khoảng giá, điểm đánh giá tối thiểu; điểm trung bình tính bằng một truy vấn `groupBy` cho cả trang |
| Đặt lịch | Chống trùng giờ kể cả khi đặt cùng lúc, giá chốt lúc đặt, máy trạng thái PENDING → CONFIRMED → COMPLETED / CANCELLED |
| Real-time | Chat theo từng lịch học và thông báo đẩy qua Socket.io (xác thực JWT ngay lúc bắt tay) |
| Thanh toán | VNPay sandbox: ký HMAC-SHA512, Return URL + IPN dùng chung một hàm idempotent, hoàn tiền khi huỷ lịch đã trả |
| Hoá đơn | PDF tạo bằng pdfkit, nhúng font DejaVu để hiển thị đủ dấu tiếng Việt |
| Đánh giá | 1 đánh giá cho mỗi buổi đã hoàn thành, ràng buộc `CHECK (rating BETWEEN 1 AND 5)` ngay trong database |
| Quản trị | Thống kê, biểu đồ 14 ngày, tìm và khoá/mở người dùng (khoá sẽ huỷ các lịch đang mở và hoàn tiền) |

## Ảnh chụp

| | |
|---|---|
| ![Chi tiết gia sư](docs/screenshots/03-chi-tiet-gia-su.png) | ![Chat theo lịch học](docs/screenshots/05-chat-theo-lich-hoc.png) |
| Chi tiết gia sư, giờ rảnh và đánh giá | Chat real-time trong một lịch học |
| ![Lịch của tôi](docs/screenshots/04-lich-cua-toi-hoc-vien.png) | ![Admin](docs/screenshots/07-admin-tong-quan.png) |
| Lịch của học viên | Tổng quan quản trị |

Ảnh được chụp tự động bằng `e2e/scripts/capture.ts` trên dữ liệu mẫu.

## Kiến trúc

```
apps/web  Next.js 16 (App Router) · React 19 · Tailwind · react-hook-form + zod · Recharts · socket.io-client
apps/api  Express · TypeScript · Prisma · PostgreSQL · Socket.io · pdfkit
e2e       Playwright
```

- API chia lớp **route → controller → service → Prisma**; lỗi nghiệp vụ dùng `AppError`, mọi lỗi đi qua một `errorHandler`; dữ liệu vào được kiểm bằng Zod.
- Monorepo npm workspaces, một `package-lock.json` chung.
- Sơ đồ: [ERD](docs/studybridge-erd.drawio) · [Class diagram](docs/studybridge-class-diagram.drawio) (mở bằng [diagrams.net](https://app.diagrams.net)) · [User stories](docs/user-stories.md)

### Bảo mật

- `helmet` cho các HTTP header an toàn; CORS (REST và Socket.io) chỉ nhận origin liệt kê trong `WEB_ORIGIN`.
- Production (`NODE_ENV=production`) không khởi động nếu JWT secret thiếu, là giá trị mẫu, ngắn hơn 32 ký tự hoặc hai secret trùng nhau.
- Giới hạn theo IP cho đăng nhập (10 lần **sai** / 15 phút), đăng ký và làm mới token. Bật ở production, hoặc đặt `RATE_LIMIT=on`.
- Mật khẩu băm bằng bcrypt; không đăng ký công khai được tài khoản ADMIN.

### Quyết định kỹ thuật đáng chú ý

- **Múi giờ:** lịch học lưu `timestamptz`, giờ rảnh tính theo UTC+7 cố định (Việt Nam không có giờ mùa hè). Truy vấn thống kê phải đổi múi giờ đúng cho từng cột (`created_at` là timestamp không múi giờ, `paid_at` là `timestamptz`), có test khoá lại.
- **Thanh toán idempotent:** Return URL và IPN cùng gọi một hàm, chuyển PENDING → PAID bằng một `updateMany` nguyên tử nên gọi lặp hay đồng thời đều không ghi đôi.
- **Hoàn tiền an toàn:** huỷ lịch đã trả thì gọi VNPay hoàn tiền trước; nếu VNPay từ chối, lịch vẫn giữ nguyên CONFIRMED và thanh toán vẫn PAID, không để hai bên lệch trạng thái.
- **Chặn tài khoản bị khoá ngay lập tức:** middleware `authenticate` kiểm `is_active` trong DB ở mỗi request, nên JWT còn hạn của người bị khoá cũng hết tác dụng.
- **Migration viết tay khi cần:** Prisma không mô hình hoá được `CHECK`, nên ràng buộc rating nằm trong migration SQL riêng.

## Chạy trên máy

Cần Node 22+ và một PostgreSQL. Có hai cách dựng database:

```bash
docker compose up -d            # Postgres + Redis (Redis hiện chưa được dùng)
```

hoặc cài PostgreSQL trực tiếp, tạo database `studybridge` rồi trỏ `DATABASE_URL` tới nó.

```bash
npm install
cp .env.example apps/api/.env   # rồi sửa DATABASE_URL, khoá VNPay sandbox...
cd apps/api
npx prisma migrate deploy
npm run prisma:seed             # môn học + tài khoản admin từ ADMIN_EMAIL / ADMIN_PASSWORD
cd ../..
npm run dev:api                 # http://localhost:4000
npm run dev:web                 # http://localhost:3000
```

## Kiểm thử

```bash
npm run test:api                # 110 test Jest + supertest trên PostgreSQL thật
npm run test:e2e                # 20 test Playwright qua trình duyệt thật (tự bật API + web nếu chưa chạy)
```

E2E dùng Microsoft Edge có sẵn (trên CI là Google Chrome), không tải trình duyệt riêng. Có thể đổi bằng biến `E2E_BROWSER`.

## CI/CD và triển khai

- [`.github/workflows/ci.yml`](.github/workflows/ci.yml): build + Jest với Postgres service, build web, chạy E2E, build hai Docker image.
- `apps/api/Dockerfile`, `apps/web/Dockerfile`: build từ thư mục gốc repo. API tự chạy `migrate deploy` và seed lúc khởi động.
- [`render.yaml`](render.yaml) + [hướng dẫn](docs/deploy.md): dựng database, API và web trên Render chỉ với một Blueprint.
- Giám sát lỗi: đặt `SENTRY_DSN` (API) và `NEXT_PUBLIC_SENTRY_DSN` (web) để bật Sentry; để trống thì tắt.

## Trạng thái

Các tuần 1–12 (nền tảng, xác thực, hồ sơ gia sư, tìm kiếm, đặt lịch, real-time, thanh toán, đánh giá, quản trị) đã xong và có test. Tuần 13–16 (E2E, CI, Docker, tài liệu) đã có phần mã và cấu hình; bản chạy công khai ở mục [Dùng thử](#dùng-thử).

### Giới hạn đã biết

- Khoá chống đặt trùng giờ và chống hoàn tiền hai lần nằm trong bộ nhớ của tiến trình, chỉ đúng khi chạy 1 instance.
- Nếu người dùng trả hai lần qua hai link VNPay, giao dịch thừa chỉ được ghi vào log, phải hoàn tay.
- Chưa có quên mật khẩu hoặc email xác nhận.
- Thông báo real-time không lưu vào database (chỉ đẩy khi đang online); tin nhắn chat thì có lưu.
- Danh sách tìm kiếm, tin nhắn và lịch chưa phân trang.
- Bộ đếm rate limit nằm trong bộ nhớ của tiến trình, chỉ đúng khi chạy 1 instance.
- Thanh toán chỉ là VNPay **sandbox**.
