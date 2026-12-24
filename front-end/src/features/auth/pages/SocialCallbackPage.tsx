import { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { setUser } from "../../../store/slices/auth.slice";
import { completeSocialFlow, socialErrorCode, socialErrorMessage } from "../../../services/api/SocialAuth.api";
import logo from "../../../assets/images/logo_quiz.png";

export default function SocialCallbackPage() {
  const { provider } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const result = useRef<ReturnType<typeof completeSocialFlow> | null>(null);
  const [error, setError] = useState("");
  const [notLinked, setNotLinked] = useState(false);

  useEffect(() => {
    let active = true;
    // StrictMode may rerun this effect while the one-time code is in flight.
    result.current ??= completeSocialFlow(provider, search);
    result.current.then((session) => {
      if (!active) return;
      if (session.mode === "link") {
        navigate("/profile?tab=security", { replace: true, state: { socialLinked: true } });
        return;
      }
      if (session.mode === "signup") {
        navigate("/register?google=1", { replace: true });
        return;
      }
      if (session.mode === "verify-email") {
        navigate(`/verify-email?email=${encodeURIComponent(session.email)}`, { replace: true });
        return;
      }
      localStorage.setItem("accessToken", session.accessToken);
      localStorage.setItem("refreshToken", session.refreshToken);
      dispatch(setUser(session.user));
      const home = session.user.role === "ADMIN" ? "/admin" : session.user.role === "TEACHER" ? "/teacher" : "/";
      navigate(session.returnPath || home, { replace: true });
    }).catch((failure) => {
      if (active) {
        setError(socialErrorMessage(failure));
        setNotLinked(provider === "google" && socialErrorCode(failure) === "SOCIAL_NOT_LINKED");
      }
    });
    return () => { active = false; };
  }, [provider, search, dispatch, navigate]);

  return (
    <main className="grid min-h-screen place-items-center bg-[#faf8f6] p-5 text-slate-900 dark:bg-[#15111d] dark:text-slate-100">
      <section className="w-full max-w-md space-y-4 rounded-3xl border border-violet-200 bg-white p-6 dark:border-violet-900 dark:bg-[#211a2d]">
        <img src={logo} alt="InnoQuiz HUBT" width="40" height="40" />
        <h1 className="text-xl font-extrabold">{error ? "Chưa hoàn tất xác thực" : "Đang xác nhận tài khoản"}</h1>
        {error ? (
          <>
            <p role="alert" className="text-sm leading-6">{error}</p>
            <div className="flex flex-wrap gap-2">
              {notLinked && <Link to="/register" className="btn-primary min-h-11">Đăng ký bằng Google</Link>}
              <Link to="/login" className="btn-primary min-h-11">Về trang đăng nhập</Link>
              <Link to="/profile?tab=security" className="btn-outline min-h-11">Liên kết tài khoản hiện có</Link>
            </div>
          </>
        ) : (
          <p role="status" className="flex items-center gap-2 text-sm"><Loader2 size={18} className="motion-safe:animate-spin" aria-hidden /> Vui lòng đợi.</p>
        )}
      </section>
    </main>
  );
}
