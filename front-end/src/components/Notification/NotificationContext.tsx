import React, { createContext, useContext, useState, useCallback } from "react";
import { useSelector } from "react-redux";
import { store, type RootState } from "../../store";
import { formatNotificationDate } from "../../services/api/Notification.api";
import { useSystemNotifications } from "./useSystemNotifications";
import type {
  NotificationItemData,
  ToastItemData,
  NotificationContextType,
  ToastType,
} from "./types";

type LocalNotification = NotificationItemData & { account: string };

const NotificationContext = createContext<NotificationContextType | undefined>(
  undefined
);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const account = useSelector((state: RootState) => state.auth.user?.id);
  const [local, setNotifications] = useState<LocalNotification[]>([]);
  const inbox = useSystemNotifications();
  const notifications: NotificationItemData[] = [
    ...inbox.items.map((item) => ({ ...item, type: "system" as const, createdAt: formatNotificationDate(item.createdAt) })),
    ...local.filter((item) => item.account === account),
  ];
  const [toasts, setToasts] = useState<ToastItemData[]>([]);

  // Deduplication cache to prevent duplicate toasts & notifications (e.g. StrictMode, double clicks)
  const recentToastsRef = React.useRef<Map<string, number>>(new Map());
  const recentNotifsRef = React.useRef<Map<string, number>>(new Map());

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const addNotification = useCallback(
    (notification: Omit<NotificationItemData, "id" | "createdAt" | "isRead">) => {
      const owner = store.getState().auth.user?.id;
      if (!owner) return;
      const dedupeKey = `${owner}::${notification.type}::${notification.title.trim()}::${notification.message.trim()}`;
      const now = Date.now();
      const lastTime = recentNotifsRef.current.get(dedupeKey);

      // Prevent duplicate notification within 2000ms
      if (lastTime && now - lastTime < 2000) {
        return;
      }
      recentNotifsRef.current.set(dedupeKey, now);

      // Clean up old keys
      if (recentNotifsRef.current.size > 20) {
        for (const [k, time] of recentNotifsRef.current.entries()) {
          if (now - time > 10000) {
            recentNotifsRef.current.delete(k);
          }
        }
      }

      const newNotif: LocalNotification = {
        ...notification,
        account: owner,
        id: `notif-${now}-${Math.random().toString(36).substring(2, 6)}`,
        createdAt: "Vừa xong",
        isRead: false,
      };

      setNotifications((prev) => {
        // Prevent duplicate if the most recent notification has identical content
        if (
          prev.length > 0 &&
          prev[0].account === owner &&
          prev[0].title === newNotif.title &&
          prev[0].message === newNotif.message
        ) {
          return prev;
        }
        return [newNotif, ...prev.filter((item) => item.account === owner)].slice(0, 30);
      });
    },
    []
  );

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((toast: Omit<ToastItemData, "id">) => {
    const dedupeKey = `${toast.type}::${toast.title.trim()}::${(toast.message || "").trim()}`;
    const now = Date.now();
    const lastTime = recentToastsRef.current.get(dedupeKey);

    // Prevent duplicate toast triggered within 1500ms (e.g. React StrictMode, double clicks)
    if (lastTime && now - lastTime < 1500) {
      return;
    }
    recentToastsRef.current.set(dedupeKey, now);

    // Clean up old keys
    if (recentToastsRef.current.size > 20) {
      for (const [k, time] of recentToastsRef.current.entries()) {
        if (now - time > 5000) {
          recentToastsRef.current.delete(k);
        }
      }
    }

    const id = `toast-${now}-${Math.random().toString(36).substring(2, 6)}`;
    const newToast: ToastItemData = { ...toast, id };

    setToasts((prev) => {
      // Guard against identical toast already currently present in the list
      const isAlreadyActive = prev.some(
        (t) =>
          t.type === newToast.type &&
          t.title === newToast.title &&
          t.message === newToast.message
      );
      if (isAlreadyActive) {
        return prev;
      }
      return [...prev, newToast];
    });
  }, []);

  const showToastHelper = useCallback(
    (type: ToastType, title: string, message?: string) => {
      addToast({ type, title, message });
    },
    [addToast]
  );

  const showSuccess = useCallback(
    (title: string, message?: string) => showToastHelper("success", title, message),
    [showToastHelper]
  );

  const showError = useCallback(
    (title: string, message?: string) => showToastHelper("error", title, message),
    [showToastHelper]
  );

  const showWarning = useCallback(
    (title: string, message?: string) => showToastHelper("warning", title, message),
    [showToastHelper]
  );

  const showInfo = useCallback(
    (title: string, message?: string) => showToastHelper("info", title, message),
    [showToastHelper]
  );

  function updateNotifications(ids: string[], action: "read" | "dismiss") {
    const selected = new Set(ids);
    const remoteIds = inbox.items.filter(({ id }) => selected.has(id)).map(({ id }) => id);
    void inbox.update(remoteIds, action).catch(() => {
      showError("Chưa cập nhật được thông báo", "Vui lòng thử lại.");
    });
    setNotifications((items) => action === "dismiss"
      ? items.filter(({ id }) => !selected.has(id))
      : items.map((item) => selected.has(item.id) ? { ...item, isRead: true } : item));
  }

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        toasts,
        inboxLoading: inbox.loading,
        inboxError: inbox.error,
        inboxBusy: inbox.busy,
        reloadInbox: inbox.reload,
        markAsRead: (id) => updateNotifications([id], "read"),
        markAllAsRead: () => updateNotifications(notifications.filter((item) => !item.isRead).map((item) => item.id), "read"),
        removeNotification: (id) => updateNotifications([id], "dismiss"),
        clearAllNotifications: () => updateNotifications(notifications.map((item) => item.id), "dismiss"),
        addNotification,
        addToast,
        removeToast,
        showSuccess,
        showError,
        showWarning,
        showInfo,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotification = (): NotificationContextType => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error(
      "useNotification must be used within a NotificationProvider"
    );
  }
  return context;
};
