import { useSelector } from "react-redux";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ArrowRight, BookOpen, DoorOpen, FileCheck2, FileInput, LayoutGrid, RotateCcw, SearchX, Users } from "lucide-react";
import type { RootState } from "../../../store";
import ActivityPage from "../../activities/ActivityPage";
import DashboardLayout from "../../../layouts/Dashboard";
import { useQuizList } from "../hooks/useQuizList";
import { QuizSearchBar } from "../components/QuizSearchBar";
import { QuizFilter } from "../components/QuizFilter";
import { QuizCard } from "../components/QuizCard";
import { QuizPagination } from "../components/QuizPagination";
import { QuizCardSkeleton } from "../components/QuizCardSkeleton";
import { useSiteInterface } from "../../site-interface/siteInterface";

const tabs = [
  { id: "overview", label: "Đề thi", icon: LayoutGrid },
  { id: "classes", label: "Lớp học", icon: Users, kind: "classes" },
  { id: "tests", label: "Bài được giao", icon: FileCheck2, kind: "assignments" },
  { id: "examRooms", label: "Phòng thi", icon: DoorOpen, kind: "rooms" },
] as const;

const headings: Record<string, [string, string]> = {
  "/practice": ["Ôn tập", "Chọn một đề để luyện từng câu theo nhịp của bạn."],
  "/mock-exam": ["Thi thử", "Chọn đề, đặt thời gian và làm bài như trong phòng thi."],
  "/flashcards": ["Flashcard", "Chọn một đề để ôn kiến thức bằng thẻ ghi nhớ."],
  "/quiz": ["Kho đề thi", "Tra cứu đề theo môn học và ngành đào tạo tại HUBT."],
  "/explore": ["Khám phá", "Tìm đề, tham gia lớp học và xem bài được giao."],
};

function Library() {
  const {
    quizzes, categories, majors, total, page, limit, totalPages, search, selectedCategory, selectedMajor,
    loading, filtersLoading, filtersError, error, handleSearchChange, handleSelectCategory, handleSelectMajor,
    handlePageChange, handlePageSizeChange, handleResetFilter, refetchQuizzes, retryFilters,
  } = useQuizList();
  const filtering = Boolean(search.trim() || selectedCategory || selectedMajor);
  const grid = "grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4";
  const outOfRange = page > totalPages;
  return (
    <section aria-label="Danh sách đề thi">
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#e6dff0] bg-white p-3.5 dark:border-[#3b2f4e] dark:bg-[#211a2d] sm:grid-cols-2 sm:p-4 md:grid-cols-[2fr_1.2fr_1.2fr]">
        <div className="min-w-0 sm:col-span-2 md:col-span-1">
          <QuizSearchBar value={search} onChange={handleSearchChange} placeholder="Tìm môn học, đề thi…" />
        </div>
        <QuizFilter categories={categories} majors={majors} category={selectedCategory} major={selectedMajor}
          onCategory={handleSelectCategory} onMajor={handleSelectMajor} loading={filtersLoading} />
      </div>
      {filtersError && <div role="alert" className="mt-3 text-sm">Chưa tải đủ bộ lọc. <button type="button" className="cursor-pointer font-bold underline" onClick={retryFilters}>Thử lại</button></div>}
      <div className="my-3 flex min-h-11 items-center justify-between gap-2 border-b border-[#e9e1ef] dark:border-[#3b2f4e]">
        <h2 aria-live="polite" className="text-lg font-extrabold tracking-tight sm:text-xl">
          {loading ? "Đang tìm đề…" : error ? "Danh sách đề thi" : filtering ? `${total} kết quả` : `Tất cả đề thi (${total})`}
        </h2>
        {filtering && <button type="button" className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-indigo-700 dark:text-indigo-300" onClick={handleResetFilter}>
          <RotateCcw size={15} aria-hidden />Xóa bộ lọc
        </button>}
      </div>
      {loading ? (
        <div className={grid} aria-busy="true">{Array.from({length: Math.min(limit, 8)}, (_, i) => <QuizCardSkeleton key={i} />)}</div>
      ) : error ? (
        <div role="alert" className="rounded-2xl border border-red-200 p-8 text-center"><p>{error}</p>
          <button type="button" className="btn-outline mt-3" onClick={refetchQuizzes}>Thử lại</button>
        </div>
      ) : quizzes.length ? (
        <>
          <div className={grid}>{quizzes.map(quiz => <QuizCard key={quiz.id} quiz={quiz} />)}</div>
          <QuizPagination currentPage={page} totalPages={totalPages} totalItems={total} onPageChange={handlePageChange}
            pageSize={limit} onPageSizeChange={handlePageSizeChange} />
        </>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700">
          <SearchX aria-hidden className="mx-auto mb-3 text-slate-500" size={30} />
          <h3 className="font-bold">{outOfRange ? "Trang này không có đề thi" : filtering ? "Không tìm thấy đề thi phù hợp" : "Chưa có đề thi"}</h3>
          {outOfRange ? <button type="button" className="btn-outline mt-4" onClick={() => handlePageChange(1)}>Về trang đầu</button> :
            filtering ? <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Thử từ khóa ngắn hơn hoặc xóa bộ lọc để xem tất cả đề.</p> :
              <Link to="/create-quiz" className="btn-primary mt-4">Tạo đề thi</Link>}
        </div>
      )}
    </section>
  );
}

export function QuizListPage() {
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const user = useSelector((state: RootState) => state.auth.user);
  const { settings } = useSiteInterface();
  const visibleTabs = tabs.filter(tab => tab.id === "overview" || settings.features[tab.kind] !== false);
  const active = visibleTabs.find(tab => tab.id === params.get("tab")) ?? tabs[0];
  const [title, hint] = headings[pathname] ?? headings["/quiz"];
  return (
    <DashboardLayout>
      <div className="base-container space-y-5 pb-8 sm:space-y-6">
        <div className="relative isolate flex flex-wrap items-center justify-between gap-5 overflow-hidden rounded-[1.6rem] border border-[#3a2850] bg-[#281a39] px-5 py-6 text-[#fff9f3] sm:px-8 sm:py-8">
          <BookOpen aria-hidden className="pointer-events-none absolute -top-9 right-2 -z-10 size-48 rotate-[-17deg] text-[#c5a4e8]/15 stroke-[0.6] sm:right-20" />
          <div>
            {active.id === "overview" || !user ? <h1 className="text-[1.75rem] leading-tight font-extrabold tracking-tight sm:text-[2.35rem]">{title}</h1> :
              <p className="text-[1.75rem] leading-tight font-extrabold tracking-tight sm:text-[2.35rem]">{title}</p>}
            <p className="mt-2 max-w-lg text-sm leading-6 text-[#e1d5ea]">{hint}</p>
          </div>
          {settings.features.converter !== false && <Link to="/converter" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#8a729e] px-3.5 text-sm font-bold text-[#fff9f3] hover:bg-white/10"><FileInput size={17} aria-hidden />Nhập PDF, Word<ArrowRight size={16} aria-hidden /></Link>}
        </div>
        <nav aria-label="Nội dung học tập" className="grid grid-cols-2 gap-1 rounded-2xl border border-[#e6dff0] bg-[#f4eff8] p-1.5 sm:flex sm:flex-wrap sm:gap-2 dark:border-[#3b2f4e] dark:bg-[#1d1728]">
          {visibleTabs.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" aria-pressed={active.id === id}
              className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-transparent px-2 text-sm font-semibold text-slate-700 hover:bg-white/80 aria-pressed:border-[#e3d5ef] aria-pressed:bg-white aria-pressed:font-extrabold aria-pressed:text-violet-800 dark:text-slate-200 dark:hover:bg-[#2e233c] dark:aria-pressed:border-[#4a3861] dark:aria-pressed:bg-[#30233e] dark:aria-pressed:text-violet-200 sm:px-4"
              onClick={() => {
                const next = new URLSearchParams(params);
                if (id === "overview") next.delete("tab");
                else next.set("tab", id);
                setParams(next);
              }}>
              <Icon size={17} aria-hidden />{label}
            </button>
          ))}
        </nav>
        {active.id === "overview" ? <Library /> : user ? <ActivityPage key={active.id} embedded kind={active.kind} /> : (
          <section className="space-y-4 rounded-2xl border border-slate-200 p-8 text-center dark:border-slate-800">
            <h2 className="text-lg font-bold">Đăng nhập để xem {active.label.toLowerCase()}</h2>
            <Link to={"/login?" + new URLSearchParams({redirect: "/explore?tab=" + active.id})} className="btn-primary">Đăng nhập</Link>
          </section>
        )}
      </div>
    </DashboardLayout>
  );
}

export default QuizListPage;
