import { ArrowRight, GraduationCap, Search } from "lucide-react";
import { useNavigate } from "react-router-dom";
import illustration from "../../../assets/images/study-desk.svg";

export default function StudyBanner() {
  const navigate = useNavigate();
  return (
    <section className="relative isolate overflow-hidden rounded-3xl bg-linear-to-br from-[#3530a4] via-[#4842d4] to-[#645aea] px-5 py-7 text-white sm:px-9 sm:py-9 xl:px-11 xl:py-10">
      <img src={illustration} alt="" width="460" height="260"
        className="pointer-events-none absolute -right-4 top-0 -z-10 w-32 sm:right-0 sm:top-1/2 sm:w-[40%] sm:-translate-y-1/2 xl:right-5 xl:w-[42%]" />
      <div className="sm:w-[62%]">
        <p className="mb-4 flex items-center gap-2 text-xs font-semibold tracking-widest text-indigo-100">
          <GraduationCap size={19} aria-hidden /> INNO QUIZ · HUBT
        </p>
        <h1 className="text-balance text-[1.75rem] leading-tight font-extrabold tracking-tight sm:text-3xl md:text-4xl xl:text-[2.5rem]">Hôm nay bạn ôn gì?</h1>
        <p className="mt-2 text-sm leading-relaxed text-indigo-50 sm:text-base">Tìm đề theo môn học và luyện tập theo cách của bạn.</p>
        <form role="search" aria-label="Tra cứu kho đề" className="mt-6 flex min-h-14 max-w-xl items-center gap-2 rounded-2xl bg-white p-1.5 pl-4 text-slate-950 shadow-sm focus-within:ring-4 focus-within:ring-indigo-300"
          onSubmit={(event) => {
            event.preventDefault();
            const term = String(new FormData(event.currentTarget).get("search") ?? "").trim();
            navigate(term ? "/explore?" + new URLSearchParams({ search: term }) : "/explore");
          }}>
          <Search className="shrink-0 text-slate-500" size={19} aria-hidden />
          <input name="search" aria-label="Tên môn học hoặc đề thi" placeholder="Tìm môn học, đề thi…" type="search"
            className="min-w-0 flex-1 text-sm outline-none placeholder:text-slate-500 sm:text-base" />
          <button type="submit" aria-label="Tìm đề" className="flex h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 text-sm font-semibold text-white hover:bg-indigo-700 sm:px-5">
            <span className="hidden sm:inline">Tìm đề</span><ArrowRight size={18} aria-hidden />
          </button>
        </form>
      </div>
    </section>
  );
}
