import { BarChart3, CircleX, Heart, History } from "lucide-react";
import { Link } from "react-router-dom";
import { showInterfaceLink, useSiteInterface } from "../../site-interface/siteInterface";

const links = [
  { label: "Tiến độ học tập", to: "/my/progress", icon: BarChart3 },
  { label: "Lịch sử làm bài", to: "/history", icon: History },
  { label: "Ôn lại câu sai", to: "/my/wrong-answers", icon: CircleX },
  { label: "Đề yêu thích", to: "/favorites", icon: Heart },
];

export default function PersonalLinks() {
  const { settings } = useSiteInterface();
  return (
    <section>
      <h2 className="mb-3 text-xl font-bold tracking-tight">Góc học tập của bạn</h2>
      <nav aria-label="Góc học tập của bạn" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {links.filter(({to}) => showInterfaceLink(settings, to)).map(({label, to, icon: Icon}) => (
          <Link key={to} to={to} className="flex min-h-12 items-center gap-2 rounded-xl border border-[#e6dff0] bg-white p-3 text-sm font-semibold hover:border-violet-400 dark:border-[#3b2f4e] dark:bg-[#211a2d]">
            <Icon size={18} className="shrink-0 text-indigo-600 dark:text-indigo-300" aria-hidden />{label}
          </Link>
        ))}
      </nav>
    </section>
  );
}
