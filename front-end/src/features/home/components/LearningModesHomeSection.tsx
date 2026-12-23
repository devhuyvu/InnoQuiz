import { BookOpen, Timer, Layers, DoorOpen, ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";

const modes = [
  { title: "Ôn tập", hint: "Học theo nhịp riêng", to: "/practice", icon: BookOpen, tone: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300" },
  { title: "Thi thử", hint: "Làm bài bấm giờ", to: "/mock-exam", icon: Timer, tone: "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300" },
  { title: "Flashcard", hint: "Ghi nhớ bằng thẻ", to: "/flashcards", icon: Layers, tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" },
  { title: "Phòng thi", hint: "Vào phòng bằng mã", to: "/exam-rooms", icon: DoorOpen, tone: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300" },
];

export default function LearningModesHomeSection() {
  return (
    <nav aria-label="Chọn cách học" className="grid grid-cols-2 gap-3 md:grid-cols-4 sm:gap-4">
      {modes.map(({title, hint, to, icon: Icon, tone}) => (
        <Link key={to} to={to} className="group relative flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition-colors hover:border-indigo-400 dark:border-slate-800 dark:bg-gray-900 2xl:flex-row 2xl:items-center 2xl:py-5">
          <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${tone}`}><Icon size={23} aria-hidden /></span>
          <span>
            <strong className="block tracking-tight">{title}</strong>
            <span className="mt-1 block text-xs leading-5 text-slate-600 dark:text-slate-300">{hint}</span>
          </span>
          <ArrowUpRight aria-hidden size={17} className="absolute top-4 right-4 text-slate-400 group-hover:text-indigo-500" />
        </Link>
      ))}
    </nav>
  );
}
