import { useEffect, useId, useRef, useState } from "react";
import { Megaphone, Pencil, Send, Trash2 } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { Button, Input, Pagination, Textarea } from "../../../components/ui";
import { useNotification } from "../../../components/Notification";
import {
  formatNotificationDate,
  notificationApi,
  type BroadcastHistory,
  type SystemBroadcast,
} from "../../../services/api/Notification.api";
import { getErrorMessage } from "../../../utils/errorMessage";

const limits = { title: 120, message: 2000 };
type BroadcastAction = { kind: "edit" | "delete"; item: SystemBroadcast };

function BroadcastDialog({ action, onClose, onSaved, onRefresh }: {
  action: BroadcastAction;
  onClose: () => void;
  onSaved: (item?: SystemBroadcast) => void;
  onRefresh: () => void;
}) {
  const { item } = action;
  const deleting = action.kind === "delete";
  const dialog = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const heading = useId();
  const description = useId();
  const [title, setTitle] = useState(item.title);
  const [message, setMessage] = useState(item.message);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setErrorMessage("");
    try {
      if (deleting) {
        await notificationApi.remove(item.id);
        onSaved();
      } else {
        onSaved(await notificationApi.edit(item, title.trim(), message.trim()));
      }
    } catch (error) {
      setErrorMessage(getErrorMessage(error, deleting ? "Chưa xóa được thông báo." : "Chưa lưu được thông báo."));
      onRefresh();
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby={heading} aria-describedby={description}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 text-slate-950 backdrop:bg-slate-950/60 dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:p-6"
      onCancel={(event) => { event.preventDefault(); if (!submitting.current) onClose(); }}>
      <form className="space-y-4" onSubmit={(event) => void submit(event)}>
        <h2 id={heading} className="text-lg font-bold">{deleting ? "Xóa thông báo toàn hệ thống" : "Sửa thông báo đã gửi"}</h2>
        <p id={description} className="wrap-anywhere text-sm text-slate-600 dark:text-slate-300">
          {deleting ? <>Thông báo <strong>{item.title}</strong> sẽ bị gỡ khỏi chuông của mọi tài khoản.</>
            : "Nội dung mới sẽ thay cho bản đang hiển thị trong chuông thông báo."}
        </p>
        {!deleting && <>
          <Input label="Tiêu đề sửa" value={title} required maxLength={limits.title} disabled={busy}
            onChange={(event) => setTitle(event.target.value)} />
          <Textarea label="Nội dung sửa" value={message} required maxLength={limits.message} rows={6} disabled={busy}
            onChange={(event) => setMessage(event.target.value)} />
        </>}
        {errorMessage && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{errorMessage}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Hủy</Button>
          <Button type="submit" variant={deleting ? "danger" : "primary"}
            disabled={busy || (!deleting && (!title.trim() || !message.trim() ||
              (title.trim() === item.title && message.trim() === item.message)))}>
            {deleting ? (busy ? "Đang xóa…" : "Xóa thông báo") : (busy ? "Đang lưu…" : "Lưu thay đổi")}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

export default function AdminNotificationsPage() {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [revision, setRevision] = useState(0);
  const [history, setHistory] = useState<BroadcastHistory>();
  const [historyError, setHistoryError] = useState(false);
  const [action, setAction] = useState<BroadcastAction | null>(null);
  const [params, setParams] = useSearchParams();
  const requestedPage = Number(params.get("page") ?? 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const publishId = useRef<string | null>(null);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const historyHeading = useRef<HTMLHeadingElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const localRequest = useRef(false);
  const { showSuccess, reloadInbox } = useNotification();
  const canPreview = Boolean(title.trim() && message.trim());

  function refreshHistory() {
    setHistoryError(false);
    setRevision((value) => value + 1);
  }

  function changePage(next: number) {
    setParams((current) => {
      const nextParams = new URLSearchParams(current);
      if (next <= 1) nextParams.delete("page");
      else nextParams.set("page", String(next));
      return nextParams;
    });
  }

  useEffect(() => {
    const abort = new AbortController();
    notificationApi.broadcasts(page, abort.signal).then((result) => {
      if (!abort.signal.aborted) {
        setHistory(result);
        setHistoryError(false);
      }
    }).catch(() => {
      if (!abort.signal.aborted) setHistoryError(true);
    });
    return () => abort.abort();
  }, [page, revision]);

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
      await notificationApi.publish({ id, title: title.trim(), message: message.trim() });
      if (page !== 1) changePage(1);
      refreshHistory();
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

  function applyHistoryChange(item?: SystemBroadcast) {
    if (!action) return;
    const selectedId = action.item.id;
    setHistory((previous) => previous && ({
      ...previous,
      data: item
        ? previous.data.map((entry) => entry.id === selectedId ? item : entry)
        : previous.data.filter((entry) => entry.id !== selectedId),
    }));
    setAction(null);
    refreshHistory();
    reloadInbox();
    showSuccess(item ? "Đã cập nhật thông báo" : "Đã xóa thông báo toàn hệ thống");
    if (!item) requestAnimationFrame(() => historyHeading.current?.focus());
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight sm:text-3xl">
          <Megaphone className="size-6 text-indigo-600 dark:text-indigo-400" aria-hidden />
          Thông báo toàn hệ thống
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Gửi và quản lý thông báo trong chuông của mọi tài khoản.</p>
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
          <h2 ref={historyHeading} tabIndex={-1} className="mb-4 text-lg font-bold">Thông báo đã gửi</h2>
          {!history && !historyError && <p role="status" className="text-sm">Đang tải lịch sử…</p>}
          {historyError && <p role="alert" className="mb-4 text-sm">Chưa tải được lịch sử.{" "}
            <button type="button" className="cursor-pointer underline" onClick={refreshHistory}>Thử lại</button>
          </p>}
          {history && !historyError && !history.data.length && <p className="text-sm">Chưa có thông báo nào trên trang này.</p>}
          {!!history?.data.length && <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {history.data.map((item) => (
              <li className="py-3 first:pt-0" key={item.id}>
                <details>
                  <summary className="cursor-pointer wrap-anywhere font-semibold">{item.title}</summary>
                  <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed">{item.message}</p>
                </details>
                <time dateTime={item.createdAt} className="mt-1 block text-xs text-slate-600 dark:text-slate-300">{formatNotificationDate(item.createdAt)}</time>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" aria-label={`Sửa thông báo: ${item.title}`}
                    onClick={() => setAction({ kind: "edit", item })}><Pencil size={15} aria-hidden />Sửa</Button>
                  <Button type="button" variant="danger" size="sm" aria-label={`Xóa thông báo: ${item.title}`}
                    onClick={() => setAction({ kind: "delete", item })}><Trash2 size={15} aria-hidden />Xóa</Button>
                </div>
              </li>
            ))}
          </ul>}
          {history && history.pagination.totalPages > 1 &&
            <Pagination currentPage={history.pagination.page} totalPages={history.pagination.totalPages}
              totalItems={history.pagination.total} showPageSizeSelector={false} onPageChange={changePage} className="mt-4" />}
        </section>
      </div>
      {action && <BroadcastDialog action={action} onClose={() => setAction(null)} onSaved={applyHistoryChange} onRefresh={refreshHistory} />}
    </div>
  );
}
