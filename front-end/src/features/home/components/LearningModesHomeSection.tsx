import { BookOpen, Timer, Layers, DoorOpen, ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { showInterfaceLink, useSiteInterface } from "../../site-interface/siteInterface";

const modes = [
  { title: "Ôn tập", hint: "Học theo nhịp riêng", to: "/practice", icon: BookOpen, tone: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300" },
  { title: "Thi thử", hint: "Làm bài bấm giờ", to: "/mock-exam", icon: Timer, tone: "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300" },
  { title: "Flashcard", hint: "Ghi nhớ bằng thẻ", to: "/flashcards", icon: Layers, tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" },
  { title: "Phòng thi", hint: "Vào phòng bằng mã", to: "/exam-rooms", icon: DoorOpen, tone: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300" },
];

export default function LearningModesHomeSection() {
  const { settings } = useSiteInterface();
  const visibleModes = modes.filter(({ to }) => showInterfaceLink(settings, to));
  if (!visibleModes.length) return null;
  return (
    <section aria-labelledby="home-modes-title">
      <h2 id="home-modes-title" className="mb-3 text-lg font-extrabold tracking-tight sm:text-xl">Chọn cách học</h2>
      <nav aria-labelledby="home-modes-title" className="grid grid-cols-2 gap-2.5 md:grid-cols-4 sm:gap-3">
        {visibleModes.map(({title, hint, to, icon: Icon, tone}) => (
          <Link key={to} to={to} className="group relative flex min-w-0 flex-col gap-2.5 rounded-2xl border border-[#e6dff0] bg-white p-3.5 transition-colors hover:border-violet-400 hover:bg-[#f9f5fc] dark:border-[#3b2f4e] dark:bg-[#211a2d] dark:hover:bg-[#2c213d] xl:flex-row xl:items-center">
            <span className={`grid size-10 shrink-0 place-items-center rounded-[0.8rem] ${tone}`}><Icon size={20} aria-hidden /></span>
            <span className="min-w-0 xl:pr-2">
              <strong className="block text-sm tracking-tight">{title}</strong>
              <span className="mt-0.5 block text-xs leading-5 text-slate-600 dark:text-slate-300">{hint}</span>
            </span>
            <ArrowUpRight aria-hidden size={15} className="absolute top-3 right-3 text-slate-500 group-hover:text-violet-700 dark:text-slate-400 xl:hidden 2xl:block" />
          </Link>
        ))}
      </nav>
    </section>
  );
}
