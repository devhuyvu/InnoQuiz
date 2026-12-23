import { useSelector } from "react-redux";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ArrowRight, DoorOpen, FileCheck2, FileInput, LayoutGrid, RotateCcw, SearchX, Users } from "lucide-react";
import type { RootState } from "../../../store";
import ActivityPage from "../../activities/ActivityPage";
import DashboardLayout from "../../../layouts/Dashboard";
import { useQuizList } from "../hooks/useQuizList";
import { QuizSearchBar } from "../components/QuizSearchBar";
import { QuizFilter } from "../components/QuizFilter";
import { QuizCard } from "../components/QuizCard";
import { QuizPagination } from "../components/QuizPagination";
import { QuizCardSkeleton } from "../components/QuizCardSkeleton";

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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-[2fr_1.2fr_1.2fr]">
        <div className="min-w-0 sm:col-span-2 md:col-span-1">
          <QuizSearchBar value={search} onChange={handleSearchChange} placeholder="Tìm môn học, đề thi…" />
        </div>
        <QuizFilter categories={categories} majors={majors} category={selectedCategory} major={selectedMajor}
          onCategory={handleSelectCategory} onMajor={handleSelectMajor} loading={filtersLoading} />
      </div>
      {filtersError && <div role="alert" className="mt-3 text-sm">Chưa tải đủ bộ lọc. <button type="button" className="cursor-pointer font-bold underline" onClick={retryFilters}>Thử lại</button></div>}
      <div className="my-3 flex min-h-11 items-center justify-between gap-2">
        <h2 aria-live="polite" className="text-lg font-semibold tracking-tight">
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
  const active = tabs.find(tab => tab.id === params.get("tab")) ?? tabs[0];
  const [title, hint] = headings[pathname] ?? headings["/quiz"];
  return (
    <DashboardLayout>
      <div className="base-container space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-indigo-50 px-5 py-6 dark:bg-indigo-950 sm:px-7">
          <div>
            {active.id === "overview" || !user ? <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1> :
              <p className="text-2xl font-bold tracking-tight">{title}</p>}
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{hint}</p>
          </div>
          <Link to="/converter" className="btn-outline min-h-11"><FileInput size={17} aria-hidden />Nhập PDF, Word<ArrowRight size={16} aria-hidden /></Link>
        </div>
        <nav aria-label="Nội dung học tập" className="grid grid-cols-2 gap-1 border-b border-slate-200 sm:flex sm:gap-4 dark:border-slate-800">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" aria-pressed={active.id === id}
              className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-t-lg border-b-2 border-transparent px-1 text-sm font-medium text-slate-600 hover:bg-slate-100 aria-pressed:border-indigo-600 aria-pressed:font-semibold aria-pressed:text-indigo-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:aria-pressed:border-indigo-400 dark:aria-pressed:text-indigo-300 sm:px-3"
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
