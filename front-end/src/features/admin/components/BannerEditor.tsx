import { useEffect, useState } from "react";
import { ImagePlus } from "lucide-react";
import { Button, Input } from "../../../components/ui";
import { useNotification } from "../../../components/Notification";
import { getErrorMessage } from "../../../utils/errorMessage";
import { InterfaceBannerContent } from "../../site-interface/InterfaceBanner";
import { bannerOptions, imageSlots, siteInterfaceApi } from "../../site-interface/siteInterface";
import type { BannerGroup, BannerImageSlot, BannerScreen, SiteBanner } from "../../site-interface/siteInterface";
import BannerDialog from "./BannerDialog";

const imageLabels: Record<BannerImageSlot, string> = { desktop: "Ảnh máy tính", mobile: "Ảnh điện thoại" };
const bannerFields = [
  { name: "alt", label: "Mô tả ảnh cho trình đọc màn hình", max: 160 },
  { name: "action", label: "Tên nút liên kết", max: 40 },
  { name: "href", label: "Đường dẫn của nút", max: 500 },
] as const;

export default function BannerEditor({ screen, original, onSave, onClose }: {
  screen: BannerScreen;
  original: SiteBanner;
  onSave: (group: BannerGroup) => void;
  onClose: () => void;
}) {
  const { showError, showSuccess } = useNotification();
  const [draft, setDraft] = useState(original);
  const [files, setFiles] = useState<Partial<Record<BannerImageSlot, File>>>({});
  const [removed, setRemoved] = useState<BannerImageSlot[]>([]);
  const [previewSlot, setPreviewSlot] = useState<BannerImageSlot>("desktop");
  const [previews, setPreviews] = useState<Partial<Record<BannerImageSlot, string>>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    const request = new AbortController();
    const urls: string[] = [];
    const getImage = async (slot: BannerImageSlot) => {
      if (removed.includes(slot)) return undefined;
      const blob = files[slot] ?? (original.images[slot]
        ? await siteInterfaceApi.adminImage(screen, slot, original, request.signal)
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
    if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type) || file.size > 1750 * 1024) {
      showError("Ảnh chưa hợp lệ", "Chọn ảnh JPG, PNG, WebP hoặc AVIF tối đa 1,7 MB.");
      return;
    }
    setFiles(current => ({ ...current, [slot]: file }));
    setRemoved(current => current.filter(item => item !== slot));
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setSaveError("");
    try {
      const group = await siteInterfaceApi.saveBanner(screen, draft, files, removed);
      onSave(group);
      showSuccess("Đã lưu banner", bannerOptions[screen].label);
    } catch (error) {
      setSaveError(getErrorMessage(error, "Không thể lưu banner. Vui lòng thử lại sau."));
    } finally {
      setSaving(false);
    }
  }

  const preview = previews[previewSlot] || previews[previewSlot === "desktop" ? "mobile" : "desktop"];
  const changed = JSON.stringify(draft) !== JSON.stringify(original) || Object.keys(files).length > 0 || removed.length > 0;
  const hasImage = draft.campusPhoto || imageSlots.some(slot => !removed.includes(slot) && (files[slot] || original.images[slot]));
  const hasContent = Boolean(draft.title.trim() || draft.description.trim() || hasImage);

  return (
    <BannerDialog title={original.revision ? "Sửa banner" : "Thêm banner"} busy={saving} onClose={onClose} wide>
    <form aria-label="Thông tin banner" onSubmit={save} className="space-y-5">
      <fieldset disabled={saving} className="grid min-w-0 items-start gap-5 md:grid-cols-2">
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
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={draft.campusPhoto} onChange={event => setDraft({ ...draft, campusPhoto: event.target.checked })}
                className="size-4 accent-indigo-600" />
              Dùng ảnh HUBT nếu chưa có ảnh riêng
            </label>
            {imageSlots.map(slot => (
              <div key={slot} className="flex flex-wrap items-center justify-between gap-2">
                <label className="grid min-w-0 flex-1 gap-1 text-sm font-medium">
                  {imageLabels[slot]}
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/avif,.avif" className="w-full min-w-0 text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-indigo-100 file:px-2.5 file:py-2 file:font-semibold file:text-indigo-900"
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
            <p className="text-xs text-slate-600 dark:text-slate-300">JPG, PNG, WebP hoặc AVIF. Tối đa 1,7 MB và 20 megapixel mỗi ảnh.</p>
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
          {draft.title || draft.description || preview || draft.campusPhoto ? (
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
      {saveError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{saveError}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" type="button" onClick={onClose} disabled={saving}>Hủy</Button>
        <Button type="submit" disabled={saving || (original.revision !== "" && !changed) || (draft.enabled && !hasContent)}>
          {saving ? "Đang lưu…" : original.revision ? "Lưu thay đổi" : "Lưu banner"}
        </Button>
      </div>
    </form>
    </BannerDialog>
  );
}
