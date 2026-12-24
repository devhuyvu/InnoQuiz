import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowUpRight, Clock3, Files, Heart, Users, BookOpen, Calculator, Code2, Languages, Landmark, GraduationCap } from "lucide-react";
import { useNotification } from "../../../components/Notification";
import { useFavorites } from "../../community/useFavorites";
import { getMediaUrl } from "../../../utils/media";
import type { Quiz } from "../../../types/quiz.types";
import { quizModeForPath } from "../quizDiscovery";
import { useSiteInterface } from "../../site-interface/siteInterface";

function subjectStyle(subject: string) {
  if (/tiếng|ngoại ngữ|english|ngôn ngữ/i.test(subject)) return { icon: Languages, theme: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200" };
  if (/toán|thống kê|xác suất|vật lý/i.test(subject)) return { icon: Calculator, theme: "bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-200" };
  if (/lập trình|java|cơ sở dữ liệu|công nghệ|mạng|tin học/i.test(subject)) return { icon: Code2, theme: "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200" };
  if (/luật|kinh tế|tài chính|quản trị/i.test(subject)) return { icon: Landmark, theme: "bg-teal-100 text-teal-900 dark:bg-teal-950 dark:text-teal-200" };
  return { icon: GraduationCap, theme: "bg-indigo-100 text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200" };
}

export function QuizCard({ quiz }: { quiz: Quiz }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { settings } = useSiteInterface();
  const { ids, loading, toggle, authenticated } = useFavorites();
  const { showError } = useNotification();
  const [saving, setSaving] = useState(false);
  const [failedCover, setFailedCover] = useState("");
  const favorite = ids.includes(quiz.id);
  const mode = quizModeForPath(pathname);
  const href = `/quiz/${quiz.id}${mode ? "?mode=" + mode : ""}`;
  const count = quiz._count?.questions ?? quiz.questions?.length ??
    quiz.sections?.reduce((total, section) => total + section.questions.length, 0) ?? 0;
  const category = quiz.category?.name || "Học phần HUBT";
  const cover = getMediaUrl(quiz.coverUrl);
  const { icon: Icon, theme } = subjectStyle(category + " " + quiz.title);
  async function saveFavorite() {
    if (!authenticated) {
      navigate("/login?" + new URLSearchParams({ redirect: "/quiz/" + quiz.id }));
      return;
    }
    setSaving(true);
    try {
      await toggle(quiz.id);
    } catch {
      showError("Không thể cập nhật yêu thích", "Vui lòng thử lại.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="quiz-card group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition-colors hover:border-indigo-400 focus-within:border-indigo-500 dark:border-slate-800 dark:bg-gray-900">
      <div className={`relative flex h-24 items-center overflow-hidden px-5 ${theme}`}>
        {cover && failedCover !== cover ? <img src={cover} alt="" loading="lazy" onError={() => setFailedCover(cover)} className="absolute inset-0 size-full object-cover" /> : (
          <>
            <div aria-hidden className="absolute -right-4 size-48 rounded-full border-[25px] border-current opacity-[.06]" />
            <Icon aria-hidden className="absolute right-16 size-24 -rotate-12 opacity-[.15]" strokeWidth={1.5} />
            <Icon aria-hidden size={36} strokeWidth={1.7} />
          </>
        )}
        {settings.features.favorites !== false && <button type="button" aria-label={`${favorite ? "Bỏ yêu thích" : "Yêu thích"} ${quiz.title}`} aria-pressed={favorite} disabled={saving || loading}
          className="absolute top-3 right-3 z-10 grid size-11 cursor-pointer place-items-center rounded-full bg-white text-slate-600 shadow-xs hover:text-rose-600 aria-pressed:text-rose-600 disabled:opacity-60 dark:bg-gray-900 dark:text-slate-300 dark:aria-pressed:text-rose-400"
          onClick={saveFavorite}>
          <Heart aria-hidden size={19} fill={favorite ? "currentColor" : "none"} />
        </button>}
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <p className="truncate text-xs font-semibold text-indigo-700 dark:text-indigo-300">{category}</p>
        <h3 className="mt-2 mb-4 text-base leading-snug font-bold tracking-tight group-hover:text-indigo-700 dark:group-hover:text-indigo-300">
          <Link className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-indigo-500 focus-visible:after:ring-inset" to={href}>
            <span className="line-clamp-2 wrap-anywhere" title={quiz.title}>{quiz.title}</span>
          </Link>
        </h3>
        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5"><Files size={15} aria-hidden />{count} câu</span>
          {quiz.timeLimit ? <span className="inline-flex items-center gap-1.5"><Clock3 size={15} aria-hidden />{quiz.timeLimit} phút</span> : null}
          {quiz._count?.attempts != null && <span className="inline-flex items-center gap-1.5"><Users size={15} aria-hidden />{quiz._count.attempts} lượt</span>}
        </div>
        <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3 text-xs font-medium text-slate-600 dark:border-slate-800 dark:text-slate-300">
          <BookOpen size={16} aria-hidden className="shrink-0" />
          <span className="truncate">{quiz.author?.name || "Chưa có tên tác giả"}</span>
          <ArrowUpRight aria-hidden size={18} className="ml-auto shrink-0 text-indigo-600 dark:text-indigo-300" />
        </div>
      </div>
    </article>
  );
}
