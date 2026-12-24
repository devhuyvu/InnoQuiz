import { useEffect, useRef } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import {
  X, Compass, BookOpen, GraduationCap, ClipboardList, ChartNoAxesColumn,
  Heart, Target, Timer, Layers, Lightbulb, Newspaper, Headphones, FileInput,
  Plus, LogOut, ShieldCheck, School, PawPrint, History, CircleX, House,
  DoorOpen, Users, UserRound,
} from "lucide-react";
import type { RootState } from "../../../store";
import { clearUser } from "../../../store/slices/auth.slice";
import { useSidebar } from "./SidebarContext";
import { useNotification } from "../../Notification";
import logo from "../../../assets/images/logo_quiz.png";
import { showInterfaceLink, useSiteInterface } from "../../../features/site-interface/siteInterface";

const groups = [
  { title: "Khám phá", links: [
    ["/", "Trang chủ", House],
    ["/explore", "Khám phá", Compass],
    ["/quiz", "Kho đề thi", BookOpen],
    ["/majors", "Khoa & chuyên ngành", GraduationCap],
    ["/converter", "Nhập PDF, Word", FileInput],
  ] },
  { title: "Học tập", links: [
    ["/practice", "Ôn tập", Target],
    ["/mock-exam", "Thi thử", Timer],
    ["/flashcards", "Flashcard", Layers],
    ["/exam-rooms", "Phòng thi", DoorOpen],
    ["/classes", "Lớp học", Users],
    ["/assignments", "Bài được giao", ClipboardList],
  ] },
  { title: "Của tôi", links: [
    ["/my-quizzes", "Đề thi của tôi", ClipboardList],
    ["/history", "Lịch sử làm bài", History],
    ["/my/progress", "Tiến độ học tập", ChartNoAxesColumn],
    ["/my/wrong-answers", "Câu hỏi sai", CircleX],
    ["/favorites", "Yêu thích", Heart],
    ["/pets", "Pet của tôi", PawPrint],
  ] },
  { title: "Tiện ích", links: [
    ["/feature-requests", "Đề xuất tính năng", Lightbulb],
    ["/news", "Tin tức", Newspaper],
    ["/contact", "Hỗ trợ", Headphones],
  ] },
] as const;

export function Sidebar() {
  const { settings } = useSiteInterface();
  const visibleGroups = groups.map(group => ({
    ...group, links: group.links.filter(([path]) => showInterfaceLink(settings, path)),
  })).filter(group => group.links.length);
  const { isMobileOpen, isCollapsed, closeMobile } = useSidebar();
  const compact = isCollapsed && !isMobileOpen;
  const user = useSelector((state: RootState) => state.auth.user);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { showSuccess } = useNotification();
  const drawer = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isMobileOpen) return;
    closeButton.current?.focus();
    return () => {
      document.getElementById("open-menu")?.focus({ preventScroll: true });
    };
  }, [isMobileOpen]);

  return (
    <>
      {isMobileOpen && <div onClick={closeMobile} className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden" aria-hidden />}
      <aside id="study-menu" ref={drawer} aria-label="Điều hướng chính"
        role={isMobileOpen ? "dialog" : undefined} aria-modal={isMobileOpen || undefined}
        className={`fixed inset-y-0 left-0 z-50 flex-col border-r border-[#e9e1ef] bg-[#fffdfa] dark:border-[#3b2f4e] dark:bg-[#1d1728] ${isMobileOpen ? "flex w-[86vw] max-w-80" : "hidden lg:flex"} ${compact ? "lg:w-20" : "lg:w-64"}`}
        onKeyDown={(event) => {
          if (!isMobileOpen) return;
          if (event.key === "Escape") closeMobile();
          if (event.key !== "Tab") return;
          const focusable = drawer.current?.querySelectorAll<HTMLElement>("a[href],button");
          if (!focusable?.length) return;
          const first = focusable[0], last = focusable[focusable.length - 1];
          if ((event.shiftKey && event.target === first) || (!event.shiftKey && event.target === last)) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
          }
        }}>
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#e9e1ef] px-5 dark:border-[#3b2f4e]">
          <Link to="/" onClick={closeMobile} className="flex items-center gap-3" aria-label={compact ? "InnoQuiz, trang chủ" : undefined}>
            <img width="38" height="38" src={logo} alt="" />
            {!compact && <span className="text-xl font-extrabold tracking-tight">Inno<span className="text-indigo-600 dark:text-indigo-400">Quiz</span>
              <span className="block text-[10px] font-bold tracking-[.17em] text-slate-600 dark:text-slate-400">HUBT EDTECH</span>
            </span>}
          </Link>
          {isMobileOpen && <button ref={closeButton} type="button" onClick={closeMobile} className="grid size-11 place-items-center rounded-xl bg-slate-100 dark:bg-slate-800" aria-label="Đóng thanh menu"><X size={19} /></button>}
        </div>
        <nav aria-label="Học tập và tài khoản" className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-3 py-5 [scrollbar-width:thin]">
          {isMobileOpen && <div className="grid gap-2">
            {user ? <Link to="/profile" onClick={closeMobile} className="btn-outline"><UserRound size={17} />{user.name}</Link> :
              <div className="grid grid-cols-2 gap-2">
                <Link to="/login" onClick={closeMobile} className="btn-outline px-2">Đăng nhập</Link>
                <Link to="/register" onClick={closeMobile} className="btn-outline px-2">Đăng ký</Link>
              </div>}
            <Link to="/create-quiz" onClick={closeMobile} className="btn-primary"><Plus size={17} />Tạo đề thi</Link>
          </div>}
          {user?.role === "ADMIN" || user?.role === "TEACHER" ? (
            <Link className="btn-secondary w-full" onClick={closeMobile} to={user.role === "ADMIN" ? "/admin" : "/teacher"} title={user.role === "ADMIN" ? "Cổng quản trị" : "Cổng giảng viên"}>
              {user.role === "ADMIN" ? <ShieldCheck size={18} /> : <School size={18} />}
              {!compact && (user.role === "ADMIN" ? "Cổng quản trị" : "Cổng giảng viên")}
            </Link>
          ) : null}
          {visibleGroups.map(group => (
            <div key={group.title} className="space-y-0.5">
              {!compact && <p className="mb-2 px-3 text-[11px] font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">{group.title}</p>}
              {group.links.map(([to, label, Icon]) => (
                <NavLink key={to} to={to} end={to === "/"} title={label} aria-label={label} onClick={closeMobile}
                  className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm transition-colors lg:min-h-10 ${compact ? "justify-center" : ""} ${isActive
                    ? "bg-[#ede3f6] font-bold text-[#553575] dark:bg-[#3c2b4f] dark:text-violet-100"
                    : "font-medium text-slate-600 hover:bg-[#f2ebf8] hover:text-slate-950 dark:text-slate-300 dark:hover:bg-[#2d223b]"}`}>
                  <Icon size={18} aria-hidden />{!compact && label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        {(!compact || isMobileOpen) && <div className="border-t border-slate-200 p-3 text-xs font-medium text-slate-600 dark:border-slate-800 dark:text-slate-300">
          {user && isMobileOpen && <button type="button" className="btn-outline mb-2 w-full" onClick={() => {
            dispatch(clearUser());
            closeMobile();
            showSuccess("Đã đăng xuất");
            navigate("/login");
          }}><LogOut size={16} />Đăng xuất</button>}
          <div className="flex justify-center gap-4">
            <Link to="/terms" onClick={closeMobile} className="py-2 hover:underline">Điều khoản</Link>
            <Link to="/privacy" onClick={closeMobile} className="py-2 hover:underline">Quyền riêng tư</Link>
          </div>
        </div>}
      </aside>
    </>
  );
}

export default Sidebar;
