import { useEffect, useState } from "react";
import { RefreshCw, SlidersHorizontal } from "lucide-react";
import { Button } from "../../../components/ui";
import { useNotification } from "../../../components/Notification";
import { getErrorMessage } from "../../../utils/errorMessage";
import BannerManager from "../components/BannerManager";
import { featureOptions, siteInterfaceApi, useSiteInterface } from "../../site-interface/siteInterface";
import type { BannerGroup, BannerScreen, InterfaceFeature, SiteInterface } from "../../site-interface/siteInterface";

const features = Object.keys(featureOptions) as InterfaceFeature[];

export default function AdminSettingsPage() {
  const { showError, showSuccess } = useNotification();
  const { refresh } = useSiteInterface();
  const [config, setConfig] = useState<SiteInterface | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [requestNumber, setRequestNumber] = useState(0);
  const [pending, setPending] = useState<Partial<Record<InterfaceFeature, boolean>>>({});

  useEffect(() => {
    const request = new AbortController();
    void siteInterfaceApi.adminConfig(request.signal).then(data => {
      if (!request.signal.aborted) setConfig(data);
    }).catch(() => {
      if (!request.signal.aborted) setLoadFailed(true);
    });
    return () => request.abort();
  }, [requestNumber]);

  function reload() {
    setConfig(null);
    setLoadFailed(false);
    setRequestNumber(value => value + 1);
  }

  async function toggle(name: InterfaceFeature, enabled: boolean) {
    setPending(current => ({ ...current, [name]: true }));
    try {
      await siteInterfaceApi.setFeature(name, enabled);
      setConfig(current => current && ({ ...current, features: { ...current.features, [name]: enabled } }));
      refresh();
      showSuccess(enabled ? "Đã hiển thị tính năng" : "Đã ẩn tính năng", featureOptions[name].label);
    } catch (error) {
      showError("Không cập nhật được tính năng", getErrorMessage(error, "Vui lòng thử lại sau."));
    } finally {
      setPending(current => ({ ...current, [name]: false }));
    }
  }

  function updateBanners(screen: BannerScreen, value: BannerGroup) {
    setConfig(current => current && ({ ...current, bannerGroups: { ...current.bannerGroups, [screen]: value } }));
    refresh();
  }
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Cài đặt giao diện</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Chọn các tính năng và banner xuất hiện trên Quiz-Hub.</p>
        </div>
        <Button variant="secondary" onClick={reload} disabled={!config && !loadFailed}><RefreshCw size={16} aria-hidden />Tải lại</Button>
      </header>
      {!config && <p role={loadFailed ? "alert" : "status"}>{loadFailed ? "Không tải được cấu hình giao diện." : "Đang tải cấu hình…"}</p>}
      {config && <>
        <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold"><SlidersHorizontal size={20} aria-hidden />Tính năng hiển thị</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Các thay đổi được lưu ngay khi bật hoặc tắt.</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {features.map(name => (
              <label key={name} className="flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 text-sm font-medium dark:border-slate-700">
                {featureOptions[name].label}
                <input type="checkbox" role="switch" disabled={pending[name]} checked={config.features[name] !== false}
                  onChange={event => void toggle(name, event.target.checked)}
                  className="size-5 shrink-0 accent-indigo-600 disabled:opacity-50" />
              </label>
            ))}
          </div>
        </section>
        <BannerManager config={config} onChange={updateBanners} />
      </>}
    </div>
  );
}
