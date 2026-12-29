import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Image, LayoutTemplate, Pencil, Plus, Trash2 } from "lucide-react";
import { Button, Input, SearchableSelect } from "../../../components/ui";
import { useNotification } from "../../../components/Notification";
import { getErrorMessage } from "../../../utils/errorMessage";
import campusImage from "../../../assets/images/hubt-campus-512.webp";
import {
  bannerGroupFor, bannerOptions, defaultHomeBanner, emptyBanner, shownBanners, siteInterfaceApi,
} from "../../site-interface/siteInterface";
import type { BannerGroup, BannerScreen, SiteBanner, SiteInterface } from "../../site-interface/siteInterface";
import BannerDialog from "./BannerDialog";
import BannerEditor from "./BannerEditor";

const screens = Object.keys(bannerOptions) as BannerScreen[];
const bannerLimit = 12;
const bannerName = (banner: SiteBanner) => banner.title || banner.description || "Banner hình ảnh";
const smallButton = "grid size-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600 disabled:opacity-35 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800";

function BannerThumbnail({ screen, banner, visible }: { screen: BannerScreen; banner: SiteBanner; visible: boolean }) {
  const { id, revision, images, campusPhoto } = banner;
  const slot = images.desktop ? "desktop" : images.mobile ? "mobile" : undefined;
  const imageKey = `${screen}:${id}:${revision}:${slot}`;
  const [preview, setPreview] = useState<{ key: string; url: string }>();
  useEffect(() => {
    if (!slot || visible) return;
    const request = new AbortController();
    let url: string | undefined;
    void siteInterfaceApi.adminImage(screen, slot, { id, revision }, request.signal).then(blob => {
      if (!request.signal.aborted) {
        url = URL.createObjectURL(blob);
        setPreview({ key: imageKey, url });
      }
    }).catch(() => {
      // Details and editing remain available if a thumbnail cannot be fetched.
    });
    return () => {
      request.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [screen, slot, id, revision, imageKey, visible]);
  const src = slot
    ? visible ? siteInterfaceApi.imageUrl(screen, slot, banner) : (preview?.key === imageKey ? preview.url : undefined)
    : campusPhoto ? campusImage : undefined;
  return (
    <div className="grid h-16 w-24 shrink-0 place-items-center overflow-hidden rounded-lg bg-indigo-50 text-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300">
      {src ? <img src={src} alt="" loading="lazy" className="size-full object-cover" /> : <Image size={20} aria-hidden />}
    </div>
  );
}

function DisplaySettings({ screen, group, pending, onSave }: {
  screen: BannerScreen;
  group: BannerGroup;
  pending: boolean;
  onSave: (group: BannerGroup) => void;
}) {
  const [mode, setMode] = useState(group.mode);
  const [interval, setInterval] = useState(String(group.intervalSeconds));
  const [showDefault, setShowDefault] = useState(group.showDefault);
  const intervalSeconds = mode === "slideshow" ? Number(interval) : group.intervalSeconds;
  const changed = mode !== group.mode || intervalSeconds !== group.intervalSeconds || showDefault !== group.showDefault;
  return (
    <form className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900"
      onSubmit={event => {
        event.preventDefault();
        if (changed && !pending) onSave({ ...group, mode, intervalSeconds, showDefault });
      }}>
      <fieldset disabled={pending} className="space-y-3">
        <legend className="mb-2 text-sm font-bold">Cách hiển thị</legend>
        <div className="grid gap-2 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" name="banner-mode" checked={mode === "single"} onChange={() => setMode("single")} className="accent-indigo-600" />
            Một banner
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="banner-mode" checked={mode === "slideshow"} onChange={() => setMode("slideshow")} className="accent-indigo-600" />
            Trình chiếu (slideshow)
          </label>
        </div>
        {mode === "slideshow" ? (
          <Input label="Số giây mỗi banner" type="number" min={3} max={30} required value={interval}
            onChange={event => setInterval(event.target.value)} />
        ) : (
          <p className="text-xs text-slate-600 dark:text-slate-300">Hiện banner đầu tiên đang bật trong danh sách.</p>
        )}
        {screen === "home" && <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={showDefault} onChange={event => setShowDefault(event.target.checked)} className="mt-1 accent-indigo-600" />
          Hiện ảnh HUBT mặc định khi chưa có banner đang bật
        </label>}
        <Button type="submit" variant="secondary" disabled={!changed}>Lưu chế độ</Button>
      </fieldset>
    </form>
  );
}

export default function BannerManager({ config, onChange }: {
  config: SiteInterface;
  onChange: (screen: BannerScreen, group: BannerGroup) => void;
}) {
  const { showError, showSuccess } = useNotification();
  const [screen, setScreen] = useState<BannerScreen>(() => screens.find(key => bannerGroupFor(config, key).items.length) ?? "home");
  const [editor, setEditor] = useState<SiteBanner>();
  const [deleteTarget, setDeleteTarget] = useState<SiteBanner>();
  const [deleteError, setDeleteError] = useState("");
  const [pending, setPending] = useState(false);
  const group = bannerGroupFor(config, screen);
  const visible = new Set(shownBanners(group).map(banner => banner.id));
  const options = screens.map(value => {
    const count = bannerGroupFor(config, value).items.length;
    return { value, label: bannerOptions[value].label, subLabel: count ? `${count} banner` : undefined, count };
  });
  const populated = options.filter(option => option.count > 0);
  const canAdd = group.items.length < bannerLimit;

  function createBanner(campus = false) {
    const draft = { ...emptyBanner, id: crypto.randomUUID() };
    setEditor(campus ? { ...draft, ...defaultHomeBanner, campusPhoto: true, action: "Tìm đề để ôn", href: "/explore" } : draft);
  }

  async function commit(save: () => Promise<BannerGroup>, message: string) {
    if (pending) return;
    setPending(true);
    setDeleteError("");
    try {
      onChange(screen, await save());
      setDeleteTarget(undefined);
      showSuccess(message);
    } catch (error) {
      const detail = getErrorMessage(error, "Vui lòng thử lại sau.");
      if (deleteTarget) setDeleteError(detail);
      else showError("Chưa cập nhật được banner", detail);
    } finally {
      setPending(false);
    }
  }

  function move(index: number, target: number) {
    const items = [...group.items];
    [items[index], items[target]] = [items[target], items[index]];
    void commit(() => siteInterfaceApi.saveDisplay(screen, { ...group, items }), "Đã đổi thứ tự banner");
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold"><LayoutTemplate size={20} aria-hidden />Banner theo màn hình</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Chọn màn hình để xem và quản lý các banner đang có.</p>
        </div>
        <Button onClick={() => createBanner()} disabled={pending || !canAdd}><Plus size={17} aria-hidden />Thêm banner</Button>
      </div>

      <div className="mt-4 max-w-md">
        <SearchableSelect label="Màn hình" options={options} value={screen} allowClear={false} disabled={pending}
          onChange={value => setScreen(value as BannerScreen)} />
      </div>
      {populated.length > 0 && <nav aria-label="Màn hình đang có banner" className="mt-3 flex flex-wrap gap-2">
        {populated.map(option => <button key={option.value} type="button" disabled={pending}
          onClick={() => setScreen(option.value)} aria-pressed={option.value === screen}
          className="rounded-full border border-indigo-100 px-3 py-1.5 text-xs font-semibold text-indigo-800 aria-pressed:bg-indigo-100 dark:border-indigo-900 dark:text-indigo-200 dark:aria-pressed:bg-indigo-950">
          {option.label} · {option.count}
        </button>)}
      </nav>}

      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(14rem,18rem)]">
        <section aria-label="Danh sách banner" className="min-w-0 space-y-3">
          <h3 className="text-sm font-bold">{bannerOptions[screen].label} · {group.items.length} banner</h3>
          {!canAdd && <p className="text-sm text-slate-600 dark:text-slate-300">Màn hình này đã có đủ {bannerLimit} banner.</p>}
          {group.items.length ? (
            <ol className="space-y-2">
              {group.items.map((banner, index) => {
                const shown = visible.has(banner.id);
                const name = bannerName(banner);
                return (
                  <li key={banner.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                    <BannerThumbnail screen={screen} banner={banner} visible={shown} />
                    <div className="min-w-0 flex-1 basis-32">
                      <p className="truncate text-sm font-semibold" title={name}>{name}</p>
                      {banner.description && banner.title && <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-300">{banner.description}</p>}
                      <p className={`mt-1 text-xs font-medium ${shown ? "text-emerald-700 dark:text-emerald-300" : "text-slate-600 dark:text-slate-300"}`}>
                        {shown ? "Đang hiển thị" : banner.enabled ? "Đang bật, chưa hiển thị" : "Đang ẩn"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" className={smallButton} disabled={pending || index === 0} aria-label={`Đưa lên: ${name}`}
                        onClick={() => move(index, index - 1)}><ArrowUp size={16} aria-hidden /></button>
                      <button type="button" className={smallButton} disabled={pending || index === group.items.length - 1} aria-label={`Đưa xuống: ${name}`}
                        onClick={() => move(index, index + 1)}><ArrowDown size={16} aria-hidden /></button>
                      <Button type="button" size="sm" variant="outline" disabled={pending} aria-label={`Sửa banner: ${name}`}
                        onClick={() => setEditor(banner)}><Pencil size={14} aria-hidden />Sửa</Button>
                      <button type="button" className={`${smallButton} text-rose-700 dark:text-rose-300`} disabled={pending} aria-label={`Xóa banner: ${name}`}
                        onClick={() => { setDeleteError(""); setDeleteTarget(banner); }}><Trash2 size={16} aria-hidden /></button>
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
            Chưa có banner tùy chỉnh cho màn hình này.
          </p>}
          {screen === "home" && <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <img src={campusImage} alt="" className="h-14 w-24 shrink-0 rounded-lg object-cover" />
            <div className="min-w-0 flex-1 basis-28">
              <p className="text-sm font-semibold">Banner HUBT mặc định</p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                {group.showDefault ? (visible.size ? "Dùng khi chưa có banner đang bật" : "Đang hiển thị") : "Đang ẩn"}
              </p>
            </div>
            <Button type="button" size="sm" variant="outline" disabled={pending || !canAdd} onClick={() => createBanner(true)}>Thay banner mặc định</Button>
          </div>}
        </section>
        <DisplaySettings key={screen + group.revision} screen={screen} group={group} pending={pending}
          onSave={next => void commit(() => siteInterfaceApi.saveDisplay(screen, next), "Đã lưu chế độ hiển thị")} />
      </div>
      {editor && <BannerEditor screen={screen} original={editor} onClose={() => setEditor(undefined)} onSave={next => {
        onChange(screen, next);
        setEditor(undefined);
      }} />}
      {deleteTarget && <BannerDialog title="Xóa banner" busy={pending} onClose={() => setDeleteTarget(undefined)}>
        <p className="wrap-anywhere text-sm text-slate-700 dark:text-slate-200">
          Banner <strong>{bannerName(deleteTarget)}</strong> và ảnh đã tải cho banner này sẽ bị xóa khỏi {bannerOptions[screen].label}.
        </p>
        {deleteError && <p role="alert" className="mt-2 text-sm text-rose-700 dark:text-rose-300">{deleteError}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={pending} onClick={() => setDeleteTarget(undefined)}>Hủy</Button>
          <Button type="button" variant="danger" disabled={pending}
            onClick={() => void commit(() => siteInterfaceApi.deleteBanner(screen, deleteTarget), "Đã xóa banner")}>
            {pending ? "Đang xóa…" : "Xóa banner"}
          </Button>
        </div>
      </BannerDialog>}
    </section>
  );
}
