import { useEffect, useState } from "react";
import { ImagePlus, LayoutTemplate, RefreshCw, SlidersHorizontal } from "lucide-react";
import { Button, Input, SearchableSelect } from "../../../components/ui";
import { useNotification } from "../../../components/Notification";
import { InterfaceBannerContent } from "../../site-interface/InterfaceBanner";
import {
  bannerOptions, emptyBanner, featureOptions, imageSlots, siteInterfaceApi, useSiteInterface,
} from "../../site-interface/siteInterface";
import type { BannerImageSlot, BannerScreen, InterfaceFeature, SiteBanner, SiteInterface } from "../../site-interface/siteInterface";

const features = Object.keys(featureOptions) as InterfaceFeature[];
const screens = (Object.keys(bannerOptions) as BannerScreen[]).map(value => ({ value, label: bannerOptions[value].label }));
const imageLabels: Record<BannerImageSlot, string> = { desktop: "Ảnh máy tính", mobile: "Ảnh điện thoại" };
const bannerFields = [
  { name: "alt", label: "Mô tả ảnh cho trình đọc màn hình", max: 160 },
  { name: "action", label: "Tên nút liên kết", max: 40 },
  { name: "href", label: "Đường dẫn của nút", max: 500 },
] as const;

function errorMessage(error: unknown) {
  return (error as { response?: { data?: { message?: string } } })?.response?.data?.message ??
    "Vui lòng thử lại sau.";
}

function BannerEditor({ screen, original, onSave }: {
  screen: BannerScreen;
  original: SiteBanner;
  onSave: (banner: SiteBanner) => void;
}) {
  const { showError, showSuccess } = useNotification();
  const [draft, setDraft] = useState(original);
  const [files, setFiles] = useState<Partial<Record<BannerImageSlot, File>>>({});
  const [removed, setRemoved] = useState<BannerImageSlot[]>([]);
  const [previewSlot, setPreviewSlot] = useState<BannerImageSlot>("desktop");
  const [previews, setPreviews] = useState<Partial<Record<BannerImageSlot, string>>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const request = new AbortController();
    const urls: string[] = [];
    const getImage = async (slot: BannerImageSlot) => {
      if (removed.includes(slot)) return undefined;
      const blob = files[slot] ?? (original.images[slot]
        ? await siteInterfaceApi.adminImage(screen, slot, original.revision, request.signal)
        : null);
      if (!blob || request.signal.aborted) return undefined;
      const url = URL.createObjectURL(blob);
      urls.push(url);
      return url;
    };
    void Promise.allSettled(imageSlots.map(getImage)).then(([desktop, mobile]) => {
      if (request.signal.aborted) return;
      setPreviews({
        desktop: desktop.status === "fulfilled" ? desktop.value : undefined,
        mobile: mobile.status === "fulfilled" ? mobile.value : undefined,
      });
      if (desktop.status === "rejected" || mobile.status === "rejected") showError("Không tải được ảnh xem trước");
    });
    return () => {
      request.abort();
      urls.forEach(URL.revokeObjectURL);
    };
  }, [files, removed, original, screen, showError]);

  function chooseFile(slot: BannerImageSlot, file?: File) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 1750 * 1024) {
      showError("Ảnh chưa hợp lệ", "Chọn ảnh JPG, PNG hoặc WebP tối đa 1,7 MB.");
      return;
    }
    setFiles(current => ({ ...current, [slot]: file }));
    setRemoved(current => current.filter(item => item !== slot));
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const banner = await siteInterfaceApi.saveBanner(screen, draft, files, removed);
      onSave(banner);
      showSuccess("Đã lưu banner", bannerOptions[screen].label);
    } catch (error) {
      showError("Không thể lưu banner", errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  const preview = previews[previewSlot] || previews[previewSlot === "desktop" ? "mobile" : "desktop"];
  const changed = JSON.stringify(draft) !== JSON.stringify(original) || Object.keys(files).length > 0 || removed.length > 0;

  return (
    <form onSubmit={save} className="mt-5 space-y-5">
      <fieldset disabled={saving} className="grid min-w-0 items-start gap-5 xl:grid-cols-2">
        <div className="space-y-4">
          <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-indigo-50 p-3 text-sm font-semibold text-indigo-950 dark:bg-indigo-950/40 dark:text-indigo-100">
            <input type="checkbox" role="switch" className="size-5 accent-indigo-600"
              checked={draft.enabled} onChange={event => setDraft({ ...draft, enabled: event.target.checked })} />
            Hiển thị banner trên màn này
          </label>
          <label className="block space-y-1 text-sm font-medium">
            <span>Tiêu đề</span>
            <Input value={draft.title} maxLength={100} onChange={event => setDraft({ ...draft, title: event.target.value })} />
          </label>
          <label className="block space-y-1 text-sm font-medium">
            <span>Nội dung banner</span>
            <textarea value={draft.description} maxLength={280} rows={3}
              onChange={event => setDraft({ ...draft, description: event.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900" />
          </label>
          {bannerFields.map(field => (
            <label key={field.name} className="block space-y-1 text-sm font-medium">
              <span>{field.label}</span>
              <Input value={draft[field.name]} maxLength={field.max}
                placeholder={field.name === "href" ? "/quiz hoặc https://…" : undefined}
                onChange={event => setDraft({ ...draft, [field.name]: event.target.value })} />
            </label>
          ))}
          <div className="space-y-2 rounded-xl border border-dashed border-slate-300 p-3 dark:border-slate-700">
            {imageSlots.map(slot => (
              <div key={slot} className="flex flex-wrap items-center justify-between gap-2">
                <label className="grid min-w-0 flex-1 gap-1 text-sm font-medium">
                  {imageLabels[slot]}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="w-full min-w-0 text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-indigo-100 file:px-2.5 file:py-2 file:font-semibold file:text-indigo-900"
                    onChange={event => { chooseFile(slot, event.target.files?.[0]); event.target.value = ""; }} />
                  {files[slot] && <span className="truncate text-xs text-slate-600 dark:text-slate-300">{files[slot]?.name}</span>}
                </label>
                {!removed.includes(slot) && (files[slot] || original.images[slot]) && (
                  <Button type="button" variant="ghost" size="sm" aria-label={`Gỡ ${imageLabels[slot].toLowerCase()}`}
                    onClick={() => {
                      setFiles(current => ({ ...current, [slot]: undefined }));
                      setRemoved(current => [...current, slot]);
                    }}>Gỡ ảnh</Button>
                )}
              </div>
            ))}
            <p className="text-xs text-slate-600 dark:text-slate-300">JPG, PNG hoặc WebP. Tối đa 1,7 MB mỗi ảnh.</p>
          </div>
        </div>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Xem trước</h3>
            <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              {imageSlots.map(slot => (
                <button key={slot} type="button" aria-pressed={previewSlot === slot}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${previewSlot === slot ? "bg-white text-indigo-800 dark:bg-slate-700 dark:text-indigo-200" : "text-slate-600 dark:text-slate-300"}`}
                  onClick={() => setPreviewSlot(slot)}>{slot === "desktop" ? "Máy tính" : "Điện thoại"}</button>
              ))}
            </div>
          </div>
          {draft.title || draft.description || preview ? (
            <div className={previewSlot === "mobile" ? "mx-auto max-w-[390px]" : undefined}>
              <InterfaceBannerContent banner={draft} images={{ desktop: preview }} preview />
            </div>
          ) : (
            <div className="grid min-h-36 place-items-center rounded-2xl border border-dashed border-slate-300 p-4 text-center text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
              <span><ImagePlus className="mx-auto mb-2" size={22} aria-hidden />Thêm ảnh hoặc văn bản để xem banner.</span>
            </div>
          )}
        </div>
      </fieldset>
      <Button type="submit" disabled={saving || !changed}>
        {saving ? "Đang lưu…" : original.revision ? "Lưu thay đổi" : "Lưu banner"}
      </Button>
    </form>
  );
}
export default function AdminSettingsPage() {
  const { showError, showSuccess } = useNotification();
  const { refresh } = useSiteInterface();
  const [config, setConfig] = useState<SiteInterface | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [requestNumber, setRequestNumber] = useState(0);
  const [screen, setScreen] = useState<BannerScreen>("home");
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
      showError("Không cập nhật được tính năng", errorMessage(error));
    } finally {
      setPending(current => ({ ...current, [name]: false }));
    }
  }

  const banner = config?.banners[screen] ?? emptyBanner;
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
        <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold"><LayoutTemplate size={20} aria-hidden />Banner theo màn hình</h2>
          <div className="mt-4 max-w-md">
            <SearchableSelect label="Màn hình" options={screens} value={screen} allowClear={false}
              onChange={value => setScreen(value as BannerScreen)} />
          </div>
          {banner.revision && <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
            {banner.enabled ? "Đang hiển thị." : "Đang ẩn."} Bạn có thể sửa nội dung, thay ảnh rồi chọn Lưu thay đổi.
          </p>}
          {screen === "home" && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Khi bật, banner này thay banner mặc định ở đầu trang chủ.
          </p>}
          <BannerEditor key={screen + banner.revision} screen={screen} original={banner} onSave={value => {
            setConfig(current => current && ({ ...current, banners: { ...current.banners, [screen]: value } }));
            refresh();
          }} />
        </section>
      </>}
    </div>
  );
}
