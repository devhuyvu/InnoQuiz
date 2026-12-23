import { ArrowRight, Files } from "lucide-react";
import { Link } from "react-router-dom";

export default function ImportBanner() {
  return (
    <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#cfebdd] bg-[#eaf7f0] p-5 dark:border-[#294737] dark:bg-[#1b3028] sm:px-7 sm:py-6">
      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#d1eddf] text-[#21533e] dark:bg-[#294737] dark:text-[#afe9cc]"><Files size={24} aria-hidden /></span>
      <div className="min-w-48 flex-1">
        <h2 className="text-lg font-bold tracking-tight">Tạo đề từ PDF hoặc Word</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Tách câu hỏi, kiểm tra đoạn đọc và chỉnh đáp án trước khi lưu.</p>
      </div>
      <Link to="/converter" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#255742] px-4 text-sm font-bold text-white hover:bg-[#194733]">Nhập tài liệu <ArrowRight size={17} aria-hidden /></Link>
    </section>
  );
}
