import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useDispatch } from "react-redux";
import { setUser } from "../../../store/slices/auth.slice";
import { Button, Input } from "../../../components/ui";
import { Eye, EyeOff, ShieldAlert, ArrowRight, RotateCcw } from "lucide-react";
import { authApi } from "../../../services/api/Auth.api";
import { useAuthForm } from "../../../hooks/useAuthForm";
import { validateLoginForm } from "../../../validations/auth.validate";
import { useNotification } from "../../../components/Notification";
import { getProfile } from "../../../services/api/User.api";
import logo from "../../../assets/images/logo_quiz.png";
import HubtCampusPhoto from "../../../components/ui/HubtCampusPhoto";
import SocialLoginButtons from "./SocialLoginButtons";
import { InterfaceBanner } from "../../site-interface/InterfaceBanner";

import { roomReturnPath } from "../../activities/roomSharing";

export default function LoginPage() {
  const [loginParams] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { showSuccess, showError, addNotification } = useNotification();

  const { values, setValues, errors, handleChange, handleBlur, validate } = useAuthForm(
    { email: "", password: "" },
    (v) => validateLoginForm(v.email, v.password),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnverifiedEmail(null);

    if (!validate()) {
      showError(
        "Thông tin chưa hợp lệ",
        "Vui lòng kiểm tra lại email và mật khẩu.",
      );
      return;
    }

    try {
      setLoading(true);
      const res = await authApi.login(values.email, values.password);
      const accessToken = res?.userInfo?.accessToken || res?.accessToken;
      const refreshToken = res?.userInfo?.refreshToken || res?.refreshToken;

      if (accessToken) {
        localStorage.setItem("accessToken", accessToken);
      }
      if (refreshToken) {
        localStorage.setItem("refreshToken", refreshToken);
      }

      let userObj = res?.userInfo || {};
      try {
        const profile = await getProfile(accessToken, res?.userInfo?.id);
        if (profile) userObj = { ...userObj, ...profile };
      } catch (e) {
        console.warn("Could not fetch extra profile, fallback to res.userInfo:", e);
      }

      dispatch(setUser(userObj));
      localStorage.setItem("user", JSON.stringify(userObj));

      const role = (userObj?.role || res?.userInfo?.role || "").toUpperCase();

      showSuccess(
        "Đăng nhập thành công",
        `Chào mừng ${userObj?.name || "bạn"} đã quay trở lại hệ thống.`
      );

      addNotification({
        title: "Đăng nhập thành công",
        message: `Phiên đăng nhập mới vừa được tạo cho ${values.email}.`,
        type: "system",
      });

      const roomReturn = roomReturnPath(loginParams.toString());
      if (roomReturn) {
        navigate(roomReturn, { replace: true });
      } else if (role === "ADMIN") {
        navigate("/admin", { replace: true });
      } else if (role === "TEACHER") {
        navigate("/teacher", { replace: true });
      } else {
        navigate("/", { replace: true });
      }
    } catch (err: unknown) {
      const apiError = err as { response?: { data?: { message?: string; code?: string } } };
      const errCode = apiError.response?.data?.code;
      const errMsg =
        apiError.response?.data?.message ||
        "Email hoặc mật khẩu không đúng. Vui lòng thử lại!";

      if (errCode === "EMAIL_NOT_VERIFIED") {
        setUnverifiedEmail(values.email);
        showError("Chưa xác minh email", errMsg);
      } else {
        showError("Đăng nhập thất bại!", errMsg);
      }
      setValues((previous) => ({ ...previous, password: "" }));
    } finally {
      setLoading(false);
    }
  };

  const handleQuickResendOtp = async () => {
    if (!unverifiedEmail) return;
    setResending(true);
    try {
      await authApi.resendOtp(unverifiedEmail);
      showSuccess("Đã gửi mã mới", "Vui lòng kiểm tra email và nhập mã OTP.");
      navigate(`/verify-email?email=${encodeURIComponent(unverifiedEmail)}`);
    } catch (err: unknown) {
      const apiError = err as { response?: { data?: { message?: string; code?: string } } };
      showError("Lỗi gửi lại mã", apiError.response?.data?.message || "Không thể gửi lại mã vào lúc này.");
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#090D1A] flex items-center justify-center p-4 sm:p-6 lg:p-10 transition-colors">
      <div className="w-full max-w-5xl bg-white dark:bg-[#111827] rounded-[20px] border border-[#E2E8F0] dark:border-slate-800 shadow-xs overflow-hidden grid grid-cols-1 lg:grid-cols-12 transition-colors">
        <section className="hidden flex-col justify-between bg-linear-to-br from-[#3530a4] to-[#5146df] p-9 text-white lg:col-span-5 lg:flex">
          <Link to="/" className="inline-flex items-center gap-3 self-start text-xl font-extrabold">
            <img src={logo} width="40" height="40" alt="" className="rounded-xl border border-indigo-300" />Inno Quiz
          </Link>
          <HubtCampusPhoto className="my-5 aspect-[8/5] w-full rounded-2xl" sizes="(min-width: 1280px) 460px, 360px" />
          <div>
            <p className="text-2xl font-bold tracking-tight">Tiếp tục ôn tập</p>
            <p className="mt-2 text-sm leading-relaxed text-indigo-100">Mở đề đã lưu, xem lại câu sai và theo dõi tiến độ học tập của bạn.</p>
          </div>
        </section>

        {/* Right Section (Login Form) */}
        <section className="lg:col-span-7 p-5 sm:p-12 flex items-center justify-center">
          <div className="w-full max-w-md">
            {/* Mobile Brand Header */}
            <div className="lg:hidden flex items-center justify-center mb-6">
              <Link to="/" className="inline-flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#1E293B] p-1.5 shadow-sm border border-slate-200 dark:border-slate-800 flex items-center justify-center">
                  <img src={logo} alt="InnoQuiz HUBT" className="w-full h-full object-contain" />
                </div>
                <div className="flex flex-col text-left">
                  <span className="text-lg font-black text-slate-900 dark:text-white leading-none">
                    Inno <span className="text-indigo-600 dark:text-indigo-400">Quiz</span>
                  </span>
                  <span className="text-[9px] font-bold text-slate-600 dark:text-slate-300 tracking-wider uppercase">HUBT EDTECH</span>
                </div>
              </Link>
            </div>

            <div className="mb-6">
              <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A] dark:text-white tracking-tight">
                Đăng nhập
              </h1>
              <p className="mt-2 text-[#475569] dark:text-slate-400 text-sm">
                Nhập email và mật khẩu của bạn để đăng nhập vào hệ thống.
              </p>
            </div>

            {/* Unverified Email Warning Banner */}
            {unverifiedEmail && (
              <div className="mb-6 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 animate-in fade-in space-y-3">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-xs font-bold text-amber-900 dark:text-amber-200">
                      Tài khoản chưa được xác minh email
                    </h2>
                    <p className="text-xs text-amber-700 dark:text-amber-300/90 mt-0.5 leading-relaxed">
                      Bạn cần xác thực mã OTP gửi về <strong>{unverifiedEmail}</strong> để có thể đăng nhập.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => navigate(`/verify-email?email=${encodeURIComponent(unverifiedEmail)}`)}
                    className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                  >
                    <span>Xác minh email ngay</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={handleQuickResendOtp}
                    disabled={resending}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#111827] border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-100/50 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${resending ? "animate-spin" : ""}`} />
                    <span>{resending ? "Đang gửi..." : "Gửi lại mã"}</span>
                  </button>
                </div>
              </div>
            )}

            <InterfaceBanner screen="login" className="mb-5" />
            <SocialLoginButtons returnPath={roomReturnPath(loginParams.toString())} disabled={loading} />
            <form className="space-y-4" onSubmit={handleSubmit} noValidate>
              <div>
                <label htmlFor="login-email" className="block text-sm font-semibold text-[#0F172A] dark:text-slate-200 mb-1.5">
                  Email
                </label>
                <Input
                  id="login-email" autoComplete="email" type="email"
                  placeholder="you@example.com"
                  value={values.email}
                  onChange={(e) => handleChange("email", e.target.value)}
                  onBlur={() => handleBlur("email")}
                  error={!!errors.email}
                />
                {errors.email && (
                  <p className="text-xs text-[#EF4444] mt-1.5 font-medium">
                    {errors.email}
                  </p>
                )}
              </div>

              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label htmlFor="login-password" className="text-sm font-semibold text-[#0F172A] dark:text-slate-200">
                    Mật khẩu
                  </label>
                </div>

                <div className="relative">
                  <Input
                    id="login-password" autoComplete="current-password" type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={values.password}
                    onChange={(e) => handleChange("password", e.target.value)}
                    onBlur={() => handleBlur("password")}
                    error={!!errors.password}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] dark:text-slate-500 hover:text-[#475569] dark:hover:text-slate-300 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-xs text-[#EF4444] mt-1.5 font-medium">
                    {errors.password}
                  </p>
                )}
                <Link
                  to="/forgot-password"
                  className="flex justify-end text-xs font-semibold text-[#4F46E5] dark:text-indigo-400 hover:text-[#4338CA] dark:hover:text-indigo-300 mt-2"
                >
                  Quên mật khẩu?
                </Link>
              </div>

              <Button type="submit" fullWidth size="lg" disabled={loading}>
                {loading ? "Đang đăng nhập..." : "Đăng nhập"}
              </Button>
            </form>


            <p className="text-center text-sm text-[#475569] dark:text-slate-400 mt-8">
              Chưa có tài khoản?{" "}
              <Link
                to="/register"
                className="font-semibold text-[#4F46E5] dark:text-indigo-400 hover:text-[#4338CA] dark:hover:text-indigo-300 hover:underline"
              >
                Đăng ký ngay
              </Link>
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
