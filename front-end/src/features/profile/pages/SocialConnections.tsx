import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link2, Unlink } from "lucide-react";
import { socialAuthApi, socialErrorMessage, socialNames } from "../../../services/api/SocialAuth.api";
import type { SocialProvider } from "../../../services/api/SocialAuth.api";

export default function SocialConnections({ recentlyLinked }: { recentlyLinked: boolean }) {
  const [connections, setConnections] = useState<Awaited<ReturnType<typeof socialAuthApi.links>> | null>(null);
  const [action, setAction] = useState<{ provider: SocialProvider; remove: boolean } | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(recentlyLinked ? "Đã liên kết tài khoản đăng nhập." : "");

  useEffect(() => {
    const controller = new AbortController();
    socialAuthApi.links(controller.signal).then(setConnections).catch(() => {
      if (!controller.signal.aborted) setError("Không tải được tài khoản liên kết.");
    });
    return () => controller.abort();
  }, []);

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    const currentPassword = password;
    setPassword("");
    try {
      if (action.remove) {
        await socialAuthApi.unlink(action.provider, currentPassword);
        setConnections(previous => previous && ({ ...previous, linked: previous.linked.filter(item => item !== action.provider) }));
        setNotice("Đã gỡ liên kết " + socialNames[action.provider] + ".");
        setAction(null);
        setBusy(false);
      } else {
        await socialAuthApi.start(action.provider, { intent: "link", password: currentPassword });
      }
    } catch (failure) {
      setError(socialErrorMessage(failure));
      setBusy(false);
    }
  }

  const providers = [...new Set([...(connections?.providers ?? []), ...(connections?.linked ?? [])])];
  if (!providers.length) return error ? <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p> : null;
  return (
    <section aria-labelledby="social-connections-title" className="space-y-4 rounded-2xl border border-[#e6dff0] bg-white p-5 dark:border-[#3b2f4e] dark:bg-[#211a2d] sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-200"><Link2 size={20} aria-hidden /></span>
        <div>
          <h2 id="social-connections-title" className="font-extrabold">Tài khoản đăng nhập liên kết</h2>
          <p className="mt-1 text-sm leading-5 text-slate-600 dark:text-slate-300">Liên kết Google hoặc Facebook để đăng nhập vào hồ sơ Quiz-Hub này.</p>
        </div>
      </div>
      <ul className="space-y-2">
        {providers.map((provider) => {
          const linked = connections?.linked.includes(provider) ?? false;
          return (
            <li key={provider} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700">
              <div>
                <strong className="block text-sm">{socialNames[provider]}</strong>
                <span className="text-xs text-slate-600 dark:text-slate-300">{linked ? "Đã liên kết" : "Chưa liên kết"}</span>
              </div>
              <button
                type="button"
                className="btn-outline min-h-11"
                disabled={busy}
                onClick={() => {
                  setError("");
                  setNotice("");
                  setPassword("");
                  setAction({ provider, remove: linked });
                }}
              >
                {linked ? <Unlink size={16} aria-hidden /> : <Link2 size={16} aria-hidden />}
                {linked ? "Gỡ liên kết" : "Liên kết"} {socialNames[provider]}
              </button>
            </li>
          );
        })}
      </ul>
      {action && (
        <form onSubmit={confirm} className="space-y-3 rounded-xl bg-violet-50 p-3 dark:bg-violet-950/30">
          <label className="block text-sm font-semibold">
            Mật khẩu Quiz-Hub
            <input
              autoComplete="current-password"
              disabled={busy}
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              className="mt-1.5 min-h-11 w-full rounded-xl border border-violet-200 bg-white px-3 text-base dark:border-violet-800 dark:bg-slate-900"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button disabled={busy || !password} type="submit" className="btn-primary min-h-11">
              {busy ? "Đang xử lý…" : action.remove ? "Xác nhận gỡ liên kết" : "Tiếp tục với " + socialNames[action.provider]}
            </button>
            <button disabled={busy} type="button" className="btn-outline min-h-11" onClick={() => { setAction(null); setPassword(""); setError(""); }}>Hủy</button>
          </div>
        </form>
      )}
      {notice && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{notice}</p>}
      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
    </section>
  );
}
