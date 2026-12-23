import { useCallback, useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { notificationApi, type InboxBroadcast } from "../../services/api/Notification.api";
import { store, type RootState } from "../../store";

const pollInterval = 45_000;
const empty: InboxBroadcast[] = [];

export function useSystemNotifications() {
  const account = useSelector((state: RootState) => state.auth.user?.id);
  const [result, setResult] = useState<{ account: string; items: InboxBroadcast[]; error: boolean }>();
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const mutation = useRef<Promise<void> | undefined>(undefined);
  const current = result?.account === account ? result : undefined;
  const reload = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    if (!account) return;
    const controller = new AbortController();
    let reading = false;

    async function read() {
      if (!account || reading || mutation.current || document.visibilityState === "hidden") return;
      reading = true;
      try {
        const items = await notificationApi.inbox(controller.signal);
        if (!controller.signal.aborted && !mutation.current) setResult({ account, items, error: false });
      } catch {
        if (!controller.signal.aborted) {
          setResult((value) => ({ account, items: value?.account === account ? value.items : empty, error: true }));
        }
      } finally {
        reading = false;
      }
    }

    void read();
    const timer = window.setInterval(read, pollInterval);
    window.addEventListener("focus", read);
    document.addEventListener("visibilitychange", read);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", read);
      document.removeEventListener("visibilitychange", read);
    };
  }, [account, revision]);

  async function update(ids: string[], action: "read" | "dismiss") {
    if (!account || ids.length === 0 || mutation.current) return;
    const task = notificationApi.updateReceipts(ids, action);
    mutation.current = task;
    setBusy(true);
    try {
      await task;
      if (store.getState().auth.user?.id !== account) return;
      const affected = new Set(ids);
      setResult((value) => {
        if (value?.account !== account) return value;
        const items = action === "dismiss"
          ? value.items.filter((item) => !affected.has(item.id))
          : value.items.map((item) => affected.has(item.id) ? { ...item, isRead: true } : item);
        return { ...value, items };
      });
    } finally {
      mutation.current = undefined;
      setBusy(false);
      reload();
    }
  }

  return { items: current?.items ?? empty, loading: Boolean(account && !current), error: current?.error ?? false, busy, reload, update };
}
