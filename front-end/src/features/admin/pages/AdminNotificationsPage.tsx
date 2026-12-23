import { useEffect, useRef, useState } from "react";
import { Megaphone, Send } from "lucide-react";
import { Button, Input, Textarea } from "../../../components/ui";
import { useNotification } from "../../../components/Notification";
import {
  formatNotificationDate,
  notificationApi,
  type SystemBroadcast,
} from "../../../services/api/Notification.api";
import { getErrorMessage } from "../../../utils/errorMessage";

const limits = { title: 120, message: 2000 };

export default function AdminNotificationsPage() {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [revision, setRevision] = useState(0);
  const [history, setHistory] = useState<{ items: SystemBroadcast[]; error: boolean }>();
  const publishId = useRef<string | null>(null);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const localRequest = useRef(false);
  const { showSuccess, reloadInbox } = useNotification();
  const canPreview = Boolean(title.trim() && message.trim());

  useEffect(() => {
    const abort = new AbortController();
    notificationApi.broadcasts(abort.signal).then((items) => {
      if (!abort.signal.aborted) setHistory({ items, error: false });
    }).catch(() => {
      if (!abort.signal.aborted) setHistory((previous) => ({ items: previous?.items ?? [], error: true }));
    });
    return () => abort.abort();
  }, [revision]);

  useEffect(() => {
    if (preview) previewHeading.current?.focus();
  }, [preview]);

  function editDraft() {
    setPreview(false);
    setSendError("");
    titleInput.current?.focus();
  }

  async function publish() {
    if (!canPreview || !preview || localRequest.current) return;
    localRequest.current = true;
    setSending(true);
    setSendError("");
    try {
      const id = publishId.current ?? (publishId.current = crypto.randomUUID());
      const item = await notificationApi.publish({ id, title: title.trim(), message: message.trim() });
      setHistory((previous) => ({
        items: [item, ...(previous?.items ?? []).filter((entry) => entry.id !== item.id)].slice(0, 30),
        error: false,
      }));
      setRevision((value) => value + 1);
      reloadInbox();
      publishId.current = null;
      setTitle("");
      setMessage("");
      setPreview(false);
      showSuccess("Đã gửi thông báo", "Thông báo đã có trong chuông của mọi tài khoản.");
      titleInput.current?.focus();
    } catch (error) {
      setSendError(getErrorMessage(error, "Chưa gửi được thông báo. Vui lòng thử lại."));
    } finally {
      localRequest.current = false;
      setSending(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight sm:text-3xl">
          <Megaphone className="size-6 text-indigo-600 dark:text-indigo-400" aria-hidden />
          Thông báo toàn hệ thống
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Gửi thông báo trong ứng dụng đến sinh viên, giảng viên và quản trị viên.</p>
      </header>
      <div className="grid items-start gap-6 xl:grid-cols-[1.2fr_1fr]">
        <form className="card space-y-4 p-4 sm:p-6" onSubmit={(event) => {
          event.preventDefault();
          if (canPreview && !preview) setPreview(true);
        }}>
          <h2 className="text-lg font-bold">Soạn thông báo</h2>
          <Input ref={titleInput} label="Tiêu đề" id="broadcast-title" value={title}
            required maxLength={limits.title} readOnly={preview} onChange={(event) => {
              publishId.current = null;
              setTitle(event.target.value);
            }} />
          <Textarea label="Nội dung" id="broadcast-message" value={message} rows={6}
            required maxLength={limits.message} readOnly={preview}
            helperText={`${message.length} / ${limits.message} ký tự`}
            onChange={(event) => {
              publishId.current = null;
              setMessage(event.target.value);
            }} />
          {!preview ? <Button type="submit" disabled={!canPreview}>Xem trước</Button> : (
            <section className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-900 dark:bg-indigo-950/60">
              <h3 ref={previewHeading} tabIndex={-1} className="font-semibold">Xem trước thông báo gửi toàn hệ thống</h3>
              <p className="wrap-anywhere font-bold">{title.trim()}</p>
              <p className="whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed">{message.trim()}</p>
              {sendError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{sendError}</p>}
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={editDraft} disabled={sending}>Quay lại chỉnh sửa</Button>
                <Button type="button" onClick={() => void publish()} disabled={sending}>
                  <Send size={16} aria-hidden />{sending ? "Đang gửi…" : "Gửi toàn hệ thống"}
                </Button>
              </div>
            </section>
          )}
        </form>
        <section className="card p-4 sm:p-6">
          <h2 className="mb-4 text-lg font-bold">Thông báo đã gửi gần đây</h2>
          {!history && <p role="status" className="text-sm">Đang tải lịch sử…</p>}
          {history?.error && <p role="alert" className="mb-4 text-sm">Chưa tải được lịch sử.{" "}
            <button type="button" className="cursor-pointer underline" onClick={() => setRevision((value) => value + 1)}>Thử lại</button>
          </p>}
          {history && !history.error && !history.items.length && <p className="text-sm">Chưa có thông báo nào.</p>}
          {!!history?.items.length && <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {history.items.map((item) => (
              <li className="py-3 first:pt-0" key={item.id}>
                <details>
                  <summary className="cursor-pointer wrap-anywhere font-semibold">{item.title}</summary>
                  <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed">{item.message}</p>
                </details>
                <time dateTime={item.createdAt} className="mt-1 block text-xs text-slate-600 dark:text-slate-300">{formatNotificationDate(item.createdAt)}</time>
              </li>
            ))}
          </ul>}
        </section>
      </div>
    </div>
  );
}
