import logo from "../../../../assets/images/logo_quiz.png";
import { Link } from "react-router-dom";

export function FooterBrand() {
  return (
    <div className="max-w-xs">
      <Link to="/" className="inline-flex items-center gap-2.5">
        <img src={logo} width="36" height="36" alt="" />
        <span className="text-lg font-bold tracking-tight text-[#0F172A] dark:text-white">
          Inno Quiz
        </span>
      </Link>

      <p className="mt-4 text-sm leading-6 text-[#64748B] dark:text-slate-400">
        Nền tảng trắc nghiệm trực tuyến giúp Sinh viên HUBT luyện tập, thi thử và ôn tập kiến thức môn học hiệu quả.
      </p>

    </div>
  );
}
