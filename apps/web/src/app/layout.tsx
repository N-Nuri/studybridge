import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/lib/auth-context";
import { NavBar } from "@/components/NavBar";
import { SentryInit } from "@/components/SentryInit";

export const metadata: Metadata = {
  title: "StudyBridge",
  description: "Nền tảng đặt lịch học 1-kèm-1 với gia sư",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body className="min-h-screen bg-slate-50 text-slate-900">
        <SentryInit />
        <AuthProvider>
          <NavBar />
          <main className="mx-auto max-w-3xl px-4 py-10">{children}</main>
        </AuthProvider>
      </body>
    </html>
  );
}
