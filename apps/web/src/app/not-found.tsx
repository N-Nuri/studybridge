import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Không tìm thấy trang</h1>
      <p className="text-sm text-slate-600">Đường dẫn này không tồn tại hoặc đã được đổi.</p>
      <Link href="/" className="text-sm font-medium text-slate-900 underline">
        Về trang chủ
      </Link>
    </div>
  );
}
