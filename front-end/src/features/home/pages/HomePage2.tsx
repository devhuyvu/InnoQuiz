import { BarChart3, CircleX, Heart, History } from "lucide-react";
import { Link } from "react-router-dom";

const links = [
  { label: "Tiến độ học tập", to: "/my/progress", icon: BarChart3 },
  { label: "Lịch sử làm bài", to: "/history", icon: History },
  { label: "Ôn lại câu sai", to: "/my/wrong-answers", icon: CircleX },
  { label: "Đề yêu thích", to: "/favorites", icon: Heart },
];

export default function PersonalLinks() {
  return (
    <section>
      <h2 className="mb-3 text-xl font-bold tracking-tight">Góc học tập của bạn</h2>
      <nav aria-label="Góc học tập của bạn" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {links.map(({label, to, icon: Icon}) => (
          <Link key={to} to={to} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm font-semibold hover:border-indigo-400 dark:border-slate-700 dark:bg-gray-900">
            <Icon size={18} className="shrink-0 text-indigo-600 dark:text-indigo-300" aria-hidden />{label}
          </Link>
        ))}
      </nav>
    </section>
  );
}
