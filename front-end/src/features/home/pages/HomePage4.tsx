import { ArrowRight, Files } from "lucide-react";
import { Link } from "react-router-dom";

export default function ImportBanner() {
  return (
    <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-indigo-100 bg-indigo-50 p-5 dark:border-indigo-900 dark:bg-indigo-950 sm:px-7 sm:py-6">
      <span className="hidden -rotate-6 rounded-xl bg-white p-3 text-indigo-600 shadow-sm sm:block"><Files size={30} aria-hidden /></span>
      <div className="min-w-48 flex-1">
        <h2 className="text-lg font-bold tracking-tight">Tạo đề từ PDF hoặc Word</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Tách câu hỏi, kiểm tra đoạn đọc và chỉnh đáp án trước khi lưu.</p>
      </div>
      <Link to="/converter" className="btn-primary min-h-11">Nhập tài liệu <ArrowRight size={17} aria-hidden /></Link>
    </section>
  );
}
