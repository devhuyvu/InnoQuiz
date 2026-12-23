import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { ArrowRight, LibraryBig } from "lucide-react";
import type { RootState } from "../../../store";
import type { Quiz } from "../../../types/quiz.types";
import { quizApi } from "../../../services/api/Quiz.api";
import { QuizCard } from "../../quizzes/components/QuizCard";
import { QuizCardSkeleton } from "../../quizzes/components/QuizCardSkeleton";

export default function PublishedQuizzesSection() {
  const userId = useSelector((state: RootState) => state.auth.user?.id);
  const [revision, setRevision] = useState(0);
  const key = `${userId || "guest"}:${revision}`;
  const [resource, setResource] = useState<{ key: string; items: Quiz[]; error: string } | null>(null);
  useEffect(() => {
    let active = true;
    quizApi.getQuizzes({ page: 1, limit: 3 }).then(data => {
      if (active) setResource({ key, items: data.items, error: "" });
    }).catch(() => {
      if (active) setResource({ key, items: [], error: "Không thể tải đề thi." });
    });
    return () => { active = false; };
  }, [key]);
  const current = resource?.key === key ? resource : null;
  const grid = "grid gap-4 md:grid-cols-3";
  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3 border-b border-[#e9e1ef] pb-2 dark:border-[#3b2f4e]">
        <h2 className="text-xl font-extrabold tracking-tight sm:text-[1.65rem]">Đề thi mới nhất</h2>
        <Link to="/quiz" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-indigo-700 hover:underline dark:text-indigo-300">Xem tất cả <ArrowRight size={17} aria-hidden /></Link>
      </div>
      {!current ? (
        <div role="status" aria-label="Đang tải đề thi" className={grid}>
          {[1, 2, 3].map(id => <QuizCardSkeleton key={id} />)}
        </div>
      ) : current.error ? (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-200 p-5">
          <p>{current.error}</p>
          <button type="button" className="btn-outline" onClick={() => setRevision(value => value + 1)}>Thử lại</button>
        </div>
      ) : current.items.length ? (
        <div className={grid}>{current.items.map(quiz => <QuizCard key={quiz.id} quiz={quiz} />)}</div>
      ) : (
        <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-dashed border-slate-300 p-6 text-sm dark:border-slate-700">
          <LibraryBig aria-hidden size={24} />
          <p className="flex-1">Chưa có đề thi phù hợp trong kho.</p>
          <Link to="/create-quiz" className="btn-outline">Tạo đề thi</Link>
        </div>
      )}
    </section>
  );
}
