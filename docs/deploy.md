# Triển khai StudyBridge lên Render

> Các bước dưới đây dùng file [`render.yaml`](../render.yaml) ở thư mục gốc. Phần cấu hình đã được viết sẵn,
> nhưng việc tạo tài khoản và bấm deploy phải do chủ repo làm trên Render.

## Kiến trúc khi chạy thật

```
Trình duyệt ──► studybridge-web (Next.js, Docker)
      │
      └───────► studybridge-api (Express + Socket.io, Docker) ──► studybridge-db (PostgreSQL)
                      ▲
VNPay ── Return URL / IPN ┘
```

Hai service dùng chung một Dockerfile mỗi bên (`apps/api/Dockerfile`, `apps/web/Dockerfile`), build từ thư mục gốc của repo.

## Các bước

1. Đẩy repo lên GitHub (xoá mọi nhánh sao lưu trước khi push nếu có).
2. Render → **New → Blueprint** → chọn repo. Render đọc `render.yaml` và tạo 3 thứ: database, API, web.
3. Điền các biến đánh dấu `sync: false` cho service `n-nuri-studybridge-api`:
   | Biến | Giá trị |
   |---|---|
   | `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET` | lấy từ email sandbox của VNPay |
   | `ADMIN_EMAIL`, `ADMIN_PASSWORD` | tài khoản quản trị. Đặt mật khẩu mạnh, **không** dùng giá trị dev |
   Muốn có sẵn dữ liệu demo thì điền thêm `DEMO_PASSWORD` (từ 8 ký tự): seed tạo 5 gia sư, 3 học viên và vài buổi học. Đổi `DEMO_PASSWORD` thì lần khởi động sau các tài khoản demo nhận mật khẩu mới. Đăng nhập thử bằng `minhanh@studybridge.demo` (gia sư) hoặc `hocvien1@studybridge.demo` (học viên).
4. `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` do Render tự sinh (`generateValue: true`), không cần điền.
5. Mỗi lần API khởi động, container chạy `prisma migrate deploy` rồi `prisma db seed` (tạo môn học và tài khoản admin), sau đó mới mở cổng.
6. Kiểm tra: `https://n-nuri-studybridge-api.onrender.com/health` trả `{"status":"ok"}`, rồi mở web và đăng nhập bằng tài khoản admin.

## Đổi tên service

`render.yaml` đang giả định tên `n-nuri-studybridge-api` và `n-nuri-studybridge-web` (tên `studybridge-api` và `studybridge-web` đã có người khác dùng trên Render). Nếu Render báo tên đã có người dùng, đổi tên rồi sửa **3 chỗ** cho khớp:
`WEB_ORIGIN`, `API_PUBLIC_URL` (của API) và `NEXT_PUBLIC_API_URL` (của web).
`NEXT_PUBLIC_API_URL` được Next.js nhúng vào JavaScript lúc **build**, nên sau khi đổi phải deploy lại web.

## VNPay sau khi có URL thật

- Return URL đã tự đúng, vì code dùng `API_PUBLIC_URL`.
- **IPN URL** phải đăng ký thủ công trên cổng quản trị VNPay sandbox: `https://<tên-api>.onrender.com/api/payments/vnpay/ipn`.
  Từ lúc này VNPay mới gọi được IPN, vì localhost thì không nhận được.

## Giới hạn của gói free (nên ghi trong CV/README để người xem hiểu)

- Service free **ngủ sau ~15 phút không có request**; lần truy cập đầu mất khoảng 30–60 giây để đánh thức.
- Database free của Render có thời hạn (hiện khoảng 30 ngày), sau đó phải nâng cấp hoặc tạo lại.
- Thông báo real-time không được lưu vào database: chỉ đẩy tới người đang online và nằm trong bộ nhớ của trang, nên tải lại trang hoặc offline lúc có sự kiện là không thấy thông báo đó. Tin nhắn chat thì có lưu.
