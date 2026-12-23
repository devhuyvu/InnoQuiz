import { useEffect, useState } from "react";
import { Globe2, UsersRound } from "lucide-react";
import { socialAuthApi, socialErrorMessage, socialNames } from "../../../services/api/SocialAuth.api";
import type { SocialProvider } from "../../../services/api/SocialAuth.api";

export default function SocialLoginButtons({ returnPath, disabled }: { returnPath: string | null; disabled: boolean }) {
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
      await socialAuthApi.start(provider, { intent: "login", returnPath });
    } catch (failure) {
      setError(socialErrorMessage(failure));
      setPending(null);
    }
  }

  if (!providers.length) return null;
  return (
    <section aria-label="Đăng nhập bằng tài khoản liên kết" className="mt-6 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-700">
      <p className="text-sm text-slate-600 dark:text-slate-300">Dùng tài khoản đã liên kết trong mục Bảo mật.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {providers.map((provider) => {
          const Icon = provider === "google" ? Globe2 : UsersRound;
          return <button key={provider} type="button" disabled={disabled || pending !== null}
            className="btn-outline min-h-11" onClick={() => void signIn(provider)}>
            <Icon size={17} aria-hidden />
            {pending === provider ? "Đang chuyển…" : "Đăng nhập bằng " + socialNames[provider]}
          </button>;
        })}
      </div>
      {error && <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">{error}</p>}
    </section>
  );
}
