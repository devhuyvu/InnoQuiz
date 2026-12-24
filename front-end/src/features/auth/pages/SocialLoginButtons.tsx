import { useEffect, useState } from "react";
import { UsersRound } from "lucide-react";
import { socialAuthApi, socialErrorMessage, socialNames } from "../../../services/api/SocialAuth.api";
import type { SocialProvider } from "../../../services/api/SocialAuth.api";
import googleLogo from "../../../assets/google/google-g.png";
import "./google-button.css";

export default function SocialLoginButtons({ returnPath = null, disabled, intent = "login" }: {
  returnPath?: string | null;
  disabled: boolean;
  intent?: "login" | "signup";
}) {
  const [providers, setProviders] = useState<SocialProvider[]>([]);
  const [pending, setPending] = useState<SocialProvider | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const request = new AbortController();
    socialAuthApi.providers(request.signal).then(setProviders).catch(() => {
      // Keep password sign-in usable if the optional provider list is unavailable.
    });
    return () => request.abort();
  }, []);

  async function signIn(provider: SocialProvider) {
    setPending(provider);
    setError("");
    try {
      await socialAuthApi.start(provider, intent === "signup" ? { intent } : { intent, returnPath });
    } catch (failure) {
      setError(socialErrorMessage(failure));
      setPending(null);
    }
  }

  const visibleProviders = intent === "signup" ? providers.filter(provider => provider === "google") : providers;
  if (!visibleProviders.length) return null;
  const action = intent === "signup" ? "Đăng ký bằng" : "Đăng nhập bằng";
  return (
    <section aria-label={action + " tài khoản liên kết"} className="mb-5 space-y-3">
      <div className="grid gap-2">
        {visibleProviders.map((provider) => {
          const google = provider === "google";
          return <button key={provider} type="button" disabled={disabled || pending !== null}
            aria-busy={pending === provider}
            className={google ? "google-auth-button" : "btn-outline min-h-11"} onClick={() => void signIn(provider)}>
            {google ? <img src={googleLogo} alt="" width="18" height="18" className="size-[18px] shrink-0 object-contain" /> : <UsersRound size={18} aria-hidden />}
            {pending === provider ? "Đang chuyển…" : action + " " + socialNames[provider]}
          </button>;
        })}
      </div>
      {error && <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">{error}</p>}
      <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
        <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" aria-hidden />
        <span>{intent === "signup" ? "Hoặc đăng ký bằng email" : "Hoặc đăng nhập bằng mật khẩu"}</span>
        <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" aria-hidden />
      </div>
    </section>
  );
}
