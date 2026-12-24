import { privateApi } from "../../utils/axiosInstance";

export interface SystemBroadcast {
  id: string;
  title: string;
  message: string;
  createdAt: string;
}

export interface InboxBroadcast extends SystemBroadcast {
  isRead: boolean;
}

export interface BroadcastHistory {
  data: SystemBroadcast[];
  pagination: { page: number; totalPages: number; total: number };
}

const path = "/notifications";
const broadcastsPath = path + "/broadcasts";
const timeFormat = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" });

export function formatNotificationDate(date: string) {
  return timeFormat.format(new Date(date));
}

export const notificationApi = {
  async inbox(signal: AbortSignal) {
    const response = await privateApi.get<{ data: InboxBroadcast[] }>(path, { signal });
    return response.data.data;
  },
  async broadcasts(page: number, signal: AbortSignal) {
    const response = await privateApi.get<BroadcastHistory>(broadcastsPath, { params: { page }, signal });
    return response.data;
  },
  async publish(input: Pick<SystemBroadcast, "id" | "title" | "message">) {
    const response = await privateApi.post<{ data: SystemBroadcast }>(broadcastsPath, input);
    return response.data.data;
  },
  async edit(item: SystemBroadcast, title: string, message: string) {
    const response = await privateApi.patch<{ data: SystemBroadcast }>(broadcastsPath + "/" + item.id, {
      title, message, previousTitle: item.title, previousMessage: item.message,
    });
    return response.data.data;
  },
  async remove(id: string) {
    await privateApi.delete(broadcastsPath + "/" + id);
  },
  async updateReceipts(ids: string[], action: "read" | "dismiss") {
    await privateApi.patch(path + "/receipts", { ids, action });
  },
};
