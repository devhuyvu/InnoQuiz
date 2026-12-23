import { Link, useLocation, useNavigate } from "react-router-dom";
import { Menu, LogOut, Plus, Sun, Moon, Search, PanelLeft, UserRound } from "lucide-react";
import { useSelector, useDispatch } from "react-redux";
import type { RootState } from "../../../store";
import { clearUser } from "../../../store/slices/auth.slice";
import { NotificationBell, useNotification } from "../../Notification";
import { useSidebar } from "../sidebar/SidebarContext";
import { useTheme } from "../../../context/ThemeContext";
import logo from "../../../assets/images/logo_quiz.png";

const titles: Record<string, string> = {
  "/": "Trang chủ", "/explore": "Khám phá", "/quiz": "Kho đề thi",
  "/mock-exam": "Thi thử", "/practice": "Ôn tập", "/flashcards": "Flashcard",
};
const iconStyle = "grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800";

export default function Header() {
  const { toggleMobile, toggleCollapse, isCollapsed, isMobileOpen } = useSidebar();
  const { theme, toggleTheme } = useTheme();
  const user = useSelector((state: RootState) => state.auth.user);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const dispatch = useDispatch();
  const { showSuccess } = useNotification();
  const title = titles[pathname];
  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-[#e9e1ef] bg-[#fffdfa]/95 px-2 backdrop-blur-md dark:border-[#3b2f4e] dark:bg-[#1d1728]/95 sm:px-5">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <button type="button" id="open-menu" onClick={toggleMobile} aria-expanded={isMobileOpen} aria-controls="study-menu" className={iconStyle + " lg:hidden"} aria-label="Mở thanh menu">
          <Menu size={21} />
        </button>
        <button type="button" onClick={toggleCollapse} className={iconStyle + " max-lg:hidden"} aria-controls="study-menu" aria-expanded={!isCollapsed}
          aria-label={isCollapsed ? "Mở rộng thanh menu" : "Thu gọn thanh menu"}>
          <PanelLeft size={20} />
        </button>
        <Link to="/" aria-label="InnoQuiz, trang chủ" className="flex items-center gap-2 lg:hidden">
          <img src={logo} alt="" width="32" height="32" />
          <span className="hidden font-extrabold tracking-tight min-[370px]:inline">Inno<span className="text-indigo-600 dark:text-indigo-400">Quiz</span></span>
        </Link>
        {title ? <span className="hidden border-l border-[#e9e1ef] pl-4 text-sm font-bold dark:border-[#4a3861] lg:block">{title}</span> : (
          <form role="search" aria-label="Tìm trong kho đề" className="relative hidden min-w-0 max-w-md flex-1 items-center md:flex"
            onSubmit={event => {
              event.preventDefault();
              const search = String(new FormData(event.currentTarget).get("search") ?? "").trim();
              if (search) navigate("/explore?" + new URLSearchParams({ search }));
            }}>
            <Search size={17} className="absolute left-3 text-slate-500" aria-hidden />
            <input type="search" name="search" aria-label="Tìm môn học, đề thi" placeholder="Tìm môn học, đề thi…"
              className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pr-3 pl-10 text-sm placeholder:text-slate-500 focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:placeholder:text-slate-400" />
          </form>
        )}
      </div>
      <div className="flex items-center gap-1 sm:gap-2">
        <button type="button" onClick={toggleTheme} className={iconStyle} aria-label="Đổi giao diện Sáng / Tối" aria-pressed={theme === "dark"}>
          {theme === "dark" ? <Sun size={20} /> : <Moon size={19} />}
        </button>
        {user && <NotificationBell />}
        <Link to="/create-quiz" className={user ? "btn-primary hidden min-h-11 sm:inline-flex" : "btn-outline hidden min-h-11 sm:inline-flex"}>
          <Plus size={17} aria-hidden />Tạo đề thi
        </Link>
        {user ? <>
          {(user.role === "ADMIN" || user.role === "TEACHER") &&
            <Link to={user.role === "ADMIN" ? "/admin" : "/teacher"} className="btn-secondary hidden xl:inline-flex">{user.role === "ADMIN" ? "Quản trị" : "Giảng viên"}</Link>}
          <Link to="/profile" aria-label="Trang cá nhân" className="flex min-h-11 items-center gap-2 rounded-xl p-1 hover:bg-slate-100 dark:hover:bg-slate-800">
            <span className="grid size-9 place-items-center overflow-hidden rounded-full bg-indigo-100 text-sm font-bold text-indigo-800">
              {user.avatar ? <img src={user.avatar} alt="" className="size-full object-cover" /> : user.name?.[0]?.toUpperCase() || <UserRound size={18} />}
            </span>
            <span className="hidden max-w-32 truncate text-sm font-medium xl:block">{user.name}</span>
          </Link>
          <button type="button" aria-label="Đăng xuất" title="Đăng xuất" className={iconStyle + " max-sm:hidden"} onClick={() => {
            dispatch(clearUser());
            showSuccess("Đã đăng xuất");
            navigate("/login");
          }}><LogOut size={18} /></button>
        </> : <>
          <Link to="/login" className="flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-slate-800">Đăng nhập</Link>
          <Link to="/register" className="btn-primary hidden min-h-11 sm:inline-flex">Đăng ký</Link>
        </>}
      </div>
    </header>
  );
}
