import { useState } from "react";
import { ArrowDown, ArrowRight, Search, Timer } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import HubtCampusPhoto from "../../../components/ui/HubtCampusPhoto";
import { QuizFilter } from "../../quizzes/components/QuizFilter";
import { useQuizFilterOptions } from "../../quizzes/hooks/useQuizList";
import { InterfaceBanner } from "../../site-interface/InterfaceBanner";
import { bannerGroupFor, defaultHomeBanner, shownBanners, useSiteInterface } from "../../site-interface/siteInterface";

export default function StudyBanner() {
  const navigate = useNavigate();
  const { settings } = useSiteInterface();
  const bannerGroup = bannerGroupFor(settings, "home");
  const [category, setCategory] = useState("");
  const [major, setMajor] = useState("");
  const { categories, majors, filtersLoading, filtersError, retryFilters } = useQuizFilterOptions();

  return (
    <section aria-labelledby="home-study-title" className="space-y-4 sm:space-y-5">
      {shownBanners(bannerGroup).length || !bannerGroup.showDefault ? (
        <>
          <h1 id="home-study-title" className="sr-only">Trang chủ Inno Quiz</h1>
          <InterfaceBanner screen="home" />
        </>
      ) : <div className="relative isolate grid overflow-hidden rounded-[1.6rem] border border-[#3a2850] bg-[#281a39] text-[#fff9f3] sm:grid-cols-[1.03fr_0.97fr] sm:rounded-[2rem]">
        <div className="relative z-10 flex min-w-0 flex-col items-start justify-center px-5 pt-7 pb-3 sm:px-8 sm:py-9 xl:px-11 xl:py-11">
          <p className="mb-2.5 text-sm font-semibold text-[#bde7d6]">Dành cho sinh viên HUBT</p>
          <h1 id="home-study-title" className="max-w-[13ch] text-balance text-[2.1rem] leading-[1.06] font-extrabold tracking-[-0.045em] text-[#fff9f3] md:text-[2.75rem] xl:text-[3.55rem]">
            {defaultHomeBanner.title}
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-[#e1d5ea] sm:mt-4 sm:text-base">
            {defaultHomeBanner.description}
          </p>
          <div className="mt-5 flex flex-wrap gap-2 sm:mt-7">
            <a href="#tra-cuu-de" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#bcebd6] px-3.5 text-sm font-extrabold text-[#182b26] hover:bg-[#d1f7e6] focus-visible:outline-[#bcebd6] sm:px-4">
              Tìm đề để ôn <ArrowDown size={16} aria-hidden />
            </a>
            {settings.features.mockExam !== false && <Link to="/mock-exam" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#8a729e] px-3.5 text-sm font-bold text-[#fff9f3] hover:bg-white/10 focus-visible:outline-[#bcebd6] sm:px-4">
              <Timer size={16} aria-hidden /> Thi thử
            </Link>}
          </div>
        </div>
        <HubtCampusPhoto
          className="min-h-48 sm:min-h-[19rem]"
          sizes="(min-width: 1280px) 560px, (min-width: 640px) 46vw, calc(100vw - 32px)"
          priority
        />
      </div>}

      <form
        id="tra-cuu-de"
        role="search"
        aria-label="Tra cứu kho đề"
        className="rounded-[1.3rem] border border-[#e6dff0] bg-white p-4 shadow-[0_12px_30px_-26px_#45306b65] dark:border-[#3b2f4e] dark:bg-[#211a2d] sm:px-5 sm:py-4"
        onSubmit={(event) => {
          event.preventDefault();
          const term = String(new FormData(event.currentTarget).get("search") ?? "").trim();
          const params = new URLSearchParams();
          if (term) params.set("search", term);
          if (category) params.set("categoryId", category);
          if (major) params.set("majorId", major);
          navigate(params.size ? "/explore?" + params : "/explore");
        }}
      >
        <div className="grid grid-cols-2 items-end gap-3 xl:grid-cols-[minmax(10rem,1.5fr)_minmax(8rem,1fr)_minmax(8rem,1fr)_auto]">
          <label className="col-span-2 grid min-w-0 gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200 xl:col-span-1">
            <span>Tên môn hoặc đề thi</span>
            <span className="flex min-h-11 items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-slate-900 focus-within:border-violet-500 focus-within:ring-2 focus-within:ring-violet-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white">
              <Search size={17} className="shrink-0 text-slate-500 dark:text-slate-400" aria-hidden />
              <input
                name="search"
                type="search"
                aria-label="Tên môn học hoặc đề thi"
                placeholder="Ví dụ: Tiếng Anh"
                className="min-w-0 flex-1 bg-transparent py-2 text-base font-normal outline-none placeholder:text-slate-500 dark:placeholder:text-slate-400 sm:text-sm"
              />
            </span>
          </label>
          <QuizFilter
            categories={categories}
            majors={majors}
            category={category}
            major={major}
            onCategory={setCategory}
            onMajor={setMajor}
            loading={filtersLoading}
            showLabels
          />
          <button type="submit" className="col-span-2 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#543695] px-4 text-sm font-bold text-white hover:bg-[#442a80] focus-visible:outline-violet-600 xl:col-span-1">
            Tìm đề <ArrowRight size={16} aria-hidden />
          </button>
        </div>
        {filtersError && (
          <p role="alert" className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Chưa tải đủ bộ lọc. <button type="button" className="font-bold underline" onClick={retryFilters}>Thử tải lại</button>
          </p>
        )}
      </form>
    </section>
  );
}
